import mongoose from 'mongoose';
import { interrupt } from '@langchain/langgraph';
import Campaign from '../../models/Campaign.js';
import Recommendation from '../../models/Recommendation.js';
import { loadRelevantMemoriesForWorkflow } from '../../services/memoryService.js';
import {
  assertCanGenerateRecommendations,
  serializeRecommendation,
} from '../../services/recommendationService.js';
import { generateRecommendations as generateWithProvider } from '../generators/generatorInterface.js';
import { formatInr } from '../../utils/currency.js';
import {
  calculateEstimatedRegistrations,
  RecommendationListSchema,
  ZERO_BUDGET_CHANNELS,
} from '../schemas.js';

function failState(message, statusCode = 400) {
  return {
    workflowStatus: 'FAILED',
    error: message,
    errorStatusCode: statusCode,
  };
}

/**
 * Node 1: Loads the campaign from MongoDB and verifies ownership and generation eligibility.
 */
export async function loadCampaign(state, config = {}) {
  const configurable = config?.configurable || {};

  if (configurable.skipDbLoad && state?.campaignBrief) {
    return {
      workflowStatus: 'CAMPAIGN_LOADED',
      error: null,
      errorStatusCode: null,
      validationErrors: [],
    };
  }

  if (!state?.campaignId || typeof state.campaignId !== 'string') {
    return failState('Invalid workflow state: campaignId is required.', 400);
  }

  if (!mongoose.isValidObjectId(state.campaignId)) {
    return failState('Invalid campaign identifier.', 400);
  }

  const campaign = await Campaign.findById(state.campaignId);
  if (!campaign) {
    return failState('Campaign not found.', 404);
  }

  if (configurable.userId && campaign.createdBy.toString() !== configurable.userId) {
    return failState('Access denied. You do not have permission to access this campaign.', 403);
  }

  if (!configurable.skipGeneration) {
    try {
      await assertCanGenerateRecommendations(campaign, Boolean(configurable.regenerate));
    } catch (err) {
      return failState(err.message, err.statusCode || 409);
    }
  }

  return {
    campaignBrief: campaign.toJSON(),
    workflowStatus: 'CAMPAIGN_LOADED',
    error: null,
    errorStatusCode: null,
    validationErrors: [],
  };
}

/**
 * Node 1b: Loads relevant long-term memory for advisory recommendation context.
 * Never alters campaignBrief, budgets, permissions, or approval decisions.
 */
export async function loadMemory(state, config = {}) {
  const configurable = config?.configurable || {};
  const emptyMemory = {
    campaignContext: [],
    userPreferences: [],
    pastDecisions: [],
    performanceInsights: [],
  };

  if (configurable.skipMemoryLoad) {
    return { memoryContext: emptyMemory };
  }

  const userId = configurable.userId || state?.campaignBrief?.createdBy;
  if (!userId || !state?.campaignBrief) {
    return { memoryContext: emptyMemory };
  }

  try {
    const memoryContext = await loadRelevantMemoriesForWorkflow({
      userId,
      campaignBrief: state.campaignBrief,
    });
    return { memoryContext };
  } catch {
    return { memoryContext: emptyMemory };
  }
}

/**
 * Node 2: Reuses the Phase 3 generator interface (or loads existing recommendations
 * when validating saved selections via skipGeneration).
 */
export async function generateRecommendations(state, config = {}) {
  const configurable = config?.configurable || {};

  if (!state?.campaignBrief || typeof state.campaignBrief !== 'object') {
    return failState('Invalid workflow state: campaignBrief is missing.', 400);
  }

  if (configurable.skipGeneration && Array.isArray(state.recommendations) && state.recommendations.length > 0) {
    return {
      workflowStatus: 'RECOMMENDATIONS_GENERATED',
      generatedFresh: false,
      error: null,
      errorStatusCode: null,
    };
  }

  if (configurable.skipGeneration && state.campaignId && mongoose.isValidObjectId(state.campaignId)) {
    const existingDocs = await Recommendation.find({ campaignId: state.campaignId }).sort({
      createdAt: 1,
    });
    if (existingDocs.length > 0) {
      const existing = existingDocs.map(serializeRecommendation);
      return {
        recommendations: existing,
        provider: existing[0].provider || 'template',
        fallbackUsed: false,
        generatedFresh: false,
        workflowStatus: 'RECOMMENDATIONS_GENERATED',
        error: null,
        errorStatusCode: null,
      };
    }
  }

  const generatorFn = configurable.generator || generateWithProvider;

  try {
    const aiResult = await generatorFn(state.campaignBrief, {
      ...(configurable.aiOptions || {}),
      memoryContext: state.memoryContext,
    });
    const validated = RecommendationListSchema.parse(aiResult?.recommendations);

    return {
      recommendations: validated,
      provider: aiResult?.provider || 'template',
      fallbackUsed: Boolean(aiResult?.fallbackUsed),
      generatedFresh: true,
      workflowStatus: 'RECOMMENDATIONS_GENERATED',
      error: null,
      errorStatusCode: null,
    };
  } catch (err) {
    return failState(err.message || 'Recommendation generation failed.', err.statusCode || 502);
  }
}

/**
 * Node 3: Deterministically calculates selected budget and estimated registrations.
 */
export async function calculateBudget(state) {
  if (!state?.campaignBrief || typeof state.campaignBrief !== 'object') {
    return failState('Invalid workflow state: campaignBrief is required.', 400);
  }

  if (!Array.isArray(state.recommendations)) {
    return failState('Invalid workflow state: recommendations must be an array.', 400);
  }

  const selectedRecommendations = [];
  let totalSelectedBudget = 0;
  let totalEstimatedRegistrations = 0;

  for (const item of state.recommendations) {
    if (!item || typeof item !== 'object') {
      return failState('Invalid workflow state: malformed recommendation entry.', 400);
    }

    const budget = Number(item.budget);
    const costPerRegistration = Number(item.costPerRegistration);

    if (!Number.isFinite(budget) || budget < 0) {
      return failState('Invalid workflow state: recommendation budget must be non-negative.', 400);
    }

    if (!Number.isFinite(costPerRegistration) || costPerRegistration <= 0) {
      return failState(
        'Invalid workflow state: recommendation costPerRegistration must be greater than 0.',
        400
      );
    }

    if (item.selected) {
      const computedRegistrations = calculateEstimatedRegistrations(budget, costPerRegistration);
      selectedRecommendations.push({
        ...item,
        budget,
        costPerRegistration,
        estimatedRegistrations: computedRegistrations,
      });
      totalSelectedBudget += budget;
      totalEstimatedRegistrations += computedRegistrations;
    }
  }

  return {
    selectedRecommendations,
    totalSelectedBudget,
    totalEstimatedRegistrations,
    workflowStatus: 'BUDGET_CALCULATED',
    error: null,
    errorStatusCode: null,
  };
}

/**
 * Node 4: Validates business rules for the selected campaign plan.
 */
export async function validatePlan(state) {
  if (
    !state?.campaignBrief ||
    typeof state.campaignBrief !== 'object' ||
    !Number.isFinite(Number(state.campaignBrief.paidBudget))
  ) {
    return failState('Invalid workflow state: valid campaignBrief.paidBudget is required.', 400);
  }

  const validationErrors = [];
  const selected = Array.isArray(state.selectedRecommendations)
    ? state.selectedRecommendations
    : [];

  if (selected.length === 0) {
    validationErrors.push('At least one recommendation must be selected.');
  }

  const maxPaidBudget = Number(state.campaignBrief.paidBudget);
  if (state.totalSelectedBudget > maxPaidBudget) {
    validationErrors.push(
      `Total selected budget (${formatInr(state.totalSelectedBudget)}) exceeds campaign paid budget (${formatInr(maxPaidBudget)}).`
    );
  }

  for (const item of selected) {
    if (ZERO_BUDGET_CHANNELS.has(item.channel) && Number(item.budget) > 0) {
      validationErrors.push(`${item.channel} recommendations must have a zero paid budget.`);
    }
  }

  if (validationErrors.length > 0) {
    return {
      validationErrors,
      workflowStatus: 'VALIDATION_FAILED',
    };
  }

  return {
    validationErrors: [],
    workflowStatus: 'VALIDATED',
  };
}

/**
 * Node 5: Pauses workflow execution using LangGraph interrupt() for human approval.
 * Resumes via Command({ resume: { decision: 'APPROVED' | 'REJECTED', reason?, userId? } }).
 */
export async function awaitApproval(state) {
  const pendingPlan = {
    campaignId: state.campaignId,
    title: state.campaignBrief?.title || '',
    program: state.campaignBrief?.program || '',
    selectedRecommendations: state.selectedRecommendations,
    totalSelectedBudget: state.totalSelectedBudget,
    totalEstimatedRegistrations: state.totalEstimatedRegistrations,
    paidBudgetLimit: state.campaignBrief?.paidBudget ?? 0,
    registrationGoal: state.campaignBrief?.registrationGoal ?? 0,
  };

  const decisionPayload = interrupt(pendingPlan);
  const decision = decisionPayload?.decision;

  if (decision === 'APPROVED') {
    return {
      pendingPlan,
      approvalDecision: 'APPROVED',
      approvedBy: decisionPayload?.userId || null,
      approvedAt: new Date().toISOString(),
      rejectionReason: null,
      workflowStatus: 'APPROVED',
    };
  }

  if (decision === 'REJECTED') {
    return {
      pendingPlan,
      approvalDecision: 'REJECTED',
      rejectionReason: decisionPayload?.reason || 'Plan requires revision.',
      workflowStatus: 'REJECTED',
    };
  }

  return failState('Invalid approval decision received.', 400);
}

/**
 * Node 6: Marks planning as completed after all validation and approval checks pass.
 */
export async function completePlanning(_state) {
  return {
    workflowStatus: 'COMPLETED',
  };
}
