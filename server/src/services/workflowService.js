import crypto from 'node:crypto';
import { Command } from '@langchain/langgraph';
import { campaignHitlGraph } from '../ai/graph/campaignGraph.js';
import { calculateEstimatedRegistrations, ZERO_BUDGET_CHANNELS } from '../ai/schemas.js';
import Campaign from '../models/Campaign.js';
import Recommendation from '../models/Recommendation.js';
import WorkflowRun from '../models/WorkflowRun.js';
import { CAMPAIGN_STATUSES } from '../utils/campaignConstants.js';
import { formatInr } from '../utils/currency.js';
import { AppError } from '../utils/errors.js';
import { MEMORY_TYPES } from '../utils/memoryConstants.js';
import { getCampaignAuditLogs, recordAuditLog } from './auditService.js';
import { findOwnedCampaignOrThrow } from './campaignService.js';
import { saveMemory } from './memoryService.js';
import {
  buildRecommendationsSummary,
  persistGeneratedRecommendations,
  serializeRecommendation,
} from './recommendationService.js';

function createThreadId(campaignId) {
  return `campaign-${campaignId}-${crypto.randomUUID()}`;
}

function validateSavedSelectionPlan(recommendationDocs, campaign) {
  const selectedDocs = recommendationDocs.filter((doc) => doc.selected);

  if (selectedDocs.length === 0) {
    throw new AppError('Cannot approve plan: at least one recommendation must be selected.', 400);
  }

  let totalSelectedBudget = 0;
  let totalEstimatedRegistrations = 0;

  for (const doc of selectedDocs) {
    if (ZERO_BUDGET_CHANNELS.has(doc.channel) && doc.budget > 0) {
      throw new AppError(`${doc.channel} recommendations must have a zero paid budget.`, 400);
    }
    totalSelectedBudget += doc.budget;
    totalEstimatedRegistrations += calculateEstimatedRegistrations(
      doc.budget,
      doc.costPerRegistration
    );
  }

  const totalPaidAllocated = recommendationDocs
    .filter((doc) => !ZERO_BUDGET_CHANNELS.has(doc.channel))
    .reduce((sum, doc) => sum + doc.budget, 0);

  if (totalSelectedBudget > campaign.paidBudget || totalPaidAllocated > campaign.paidBudget) {
    throw new AppError(
      `Cannot approve plan: selected budget (${formatInr(totalSelectedBudget)}) exceeds campaign paid budget (${formatInr(campaign.paidBudget)}).`,
      400
    );
  }

  return {
    selectedDocs,
    totalSelectedBudget,
    totalEstimatedRegistrations,
  };
}

async function assertInterruptWaiting(graph, threadId) {
  const snapshot = await graph.getState({ configurable: { thread_id: threadId } });
  const hasInterrupt = Boolean(
    snapshot?.tasks?.some((task) => Array.isArray(task.interrupts) && task.interrupts.length > 0)
  );

  if (!hasInterrupt) {
    throw new AppError(
      'Workflow is not paused waiting for approval on this checkpoint thread.',
      409
    );
  }

  return snapshot;
}

/**
 * Executes the LangGraph campaign planning workflow.
 * When requireApproval is true and plan validation succeeds, LangGraph pauses
 * via interrupt() and persists a resumable checkpoint under a unique thread_id.
 */
export async function runCampaignPlanningWorkflow(campaignId, userId, options = {}) {
  const {
    regenerate = false,
    skipGeneration = false,
    requireApproval = false,
    graph = campaignHitlGraph,
    generator,
    aiOptions = {},
  } = options;

  const threadId = options.threadId || createThreadId(campaignId);

  const result = await graph.invoke(
    {
      campaignId,
      enableHitl: Boolean(requireApproval),
    },
    {
      configurable: {
        thread_id: threadId,
        userId,
        regenerate,
        skipGeneration,
        generator,
        aiOptions,
      },
    }
  );

  if (result.workflowStatus === 'FAILED' || result.error) {
    throw new AppError(
      result.error || 'Campaign planning workflow failed.',
      result.errorStatusCode || 500
    );
  }

  const campaign = await Campaign.findById(campaignId);
  let recommendations = result.recommendations;

  if (result.generatedFresh && campaign) {
    recommendations = await persistGeneratedRecommendations(
      campaign,
      result.recommendations,
      result.provider,
      userId
    );
  }

  const selectedRecommendations = recommendations.filter((item) => item.selected);
  const summary = campaign
    ? buildRecommendationsSummary(recommendations, campaign)
    : {
        count: recommendations.length,
        selectedCount: selectedRecommendations.length,
        totalSelectedBudget: result.totalSelectedBudget,
        totalEstimatedRegistrations: result.totalEstimatedRegistrations,
        paidBudgetLimit: result.campaignBrief?.paidBudget ?? 0,
        registrationGoal: result.campaignBrief?.registrationGoal ?? 0,
      };

  const interruptValue =
    Array.isArray(result.__interrupt__) && result.__interrupt__.length > 0
      ? result.__interrupt__[0].value
      : null;

  if (interruptValue && campaign) {
    campaign.status = CAMPAIGN_STATUSES.PLANNING;
    await campaign.save();

    await WorkflowRun.create({
      threadId,
      campaignId: campaign._id,
      createdBy: userId,
      workflowStatus: 'PENDING_APPROVAL',
      approvalDecision: 'PENDING',
      pendingPlan: interruptValue,
      validationErrors: [],
      provider: result.provider || 'template',
      fallbackUsed: Boolean(result.fallbackUsed),
    });

    await recordAuditLog({
      userId,
      campaignId: campaign._id,
      action: 'PLAN_PENDING_APPROVAL',
      decision: 'PENDING',
      details: {
        threadId,
        totalSelectedBudget: interruptValue.totalSelectedBudget,
        totalEstimatedRegistrations: interruptValue.totalEstimatedRegistrations,
        selectedChannels: interruptValue.selectedRecommendations.map((item) => item.channel),
      },
    });

    return {
      campaignId: result.campaignId,
      campaignStatus: campaign.status,
      threadId,
      workflowStatus: 'PENDING_APPROVAL',
      approvalDecision: 'PENDING',
      validationStatus: 'VALID',
      validationErrors: [],
      pendingPlan: interruptValue,
      recommendations,
      selectedRecommendations,
      totalSelectedBudget: result.totalSelectedBudget,
      totalEstimatedRegistrations: result.totalEstimatedRegistrations,
      memoryContext: result.memoryContext,
      provider: result.provider,
      fallbackUsed: Boolean(result.fallbackUsed),
      summary,
    };
  }

  if (campaign) {
    await WorkflowRun.create({
      threadId,
      campaignId: campaign._id,
      createdBy: userId,
      workflowStatus: result.workflowStatus,
      approvalDecision: null,
      validationErrors: result.validationErrors || [],
      provider: result.provider || 'template',
      fallbackUsed: Boolean(result.fallbackUsed),
    });

    await recordAuditLog({
      userId,
      campaignId: campaign._id,
      action:
        result.workflowStatus === 'COMPLETED'
          ? 'WORKFLOW_COMPLETED'
          : 'WORKFLOW_VALIDATION_FAILED',
      decision: 'NONE',
      details: {
        threadId,
        validationErrors: result.validationErrors || [],
      },
    });
  }

  return {
    campaignId: result.campaignId,
    campaignStatus: campaign?.status || result.campaignBrief?.status,
    threadId,
    workflowStatus: result.workflowStatus,
    approvalDecision: null,
    validationStatus: result.validationErrors.length === 0 ? 'VALID' : 'INVALID',
    validationErrors: result.validationErrors,
    pendingPlan: null,
    recommendations,
    selectedRecommendations,
    totalSelectedBudget: result.totalSelectedBudget,
    totalEstimatedRegistrations: result.totalEstimatedRegistrations,
    memoryContext: result.memoryContext,
    provider: result.provider,
    fallbackUsed: Boolean(result.fallbackUsed),
    summary,
  };
}

/**
 * Resumes a paused LangGraph workflow with an APPROVED decision using the original thread_id.
 */
export async function approveCampaignWorkflow(campaignId, userId, options = {}) {
  const { graph = campaignHitlGraph } = options;
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
    throw new AppError('Launched campaigns cannot be approved again.', 409);
  }
  if (campaign.status === CAMPAIGN_STATUSES.APPROVED) {
    throw new AppError('Campaign plan has already been approved.', 409);
  }

  const workflowRun = await WorkflowRun.findOne({ campaignId: campaign._id }).sort({
    createdAt: -1,
  });

  if (!workflowRun) {
    throw new AppError('No workflow run found for this campaign.', 409);
  }
  if (workflowRun.approvalDecision === 'APPROVED') {
    throw new AppError('Campaign plan has already been approved.', 409);
  }
  if (workflowRun.approvalDecision === 'REJECTED') {
    throw new AppError(
      'Rejected campaign plan cannot be approved. Revise the plan and submit a new approval workflow.',
      409
    );
  }
  if (workflowRun.workflowStatus !== 'PENDING_APPROVAL') {
    throw new AppError('Workflow is not currently awaiting approval.', 409);
  }

  await assertInterruptWaiting(graph, workflowRun.threadId);

  const recommendationDocs = await Recommendation.find({ campaignId: campaign._id }).sort({
    createdAt: 1,
  });
  const { selectedDocs, totalSelectedBudget, totalEstimatedRegistrations } =
    validateSavedSelectionPlan(recommendationDocs, campaign);

  const resumed = await graph.invoke(
    new Command({
      resume: {
        decision: 'APPROVED',
        userId,
      },
    }),
    {
      configurable: {
        thread_id: workflowRun.threadId,
        userId,
      },
    }
  );

  if (resumed.workflowStatus !== 'COMPLETED' || resumed.approvalDecision !== 'APPROVED') {
    throw new AppError('LangGraph approval step did not complete cleanly.', 409);
  }

  const approvedAt = new Date();
  campaign.status = CAMPAIGN_STATUSES.APPROVED;
  await campaign.save();

  const selectedIds = selectedDocs.map((doc) => doc._id);
  await Recommendation.updateMany(
    { campaignId: campaign._id },
    { $set: { approved: false } }
  );
  await Recommendation.updateMany(
    { _id: { $in: selectedIds } },
    { $set: { approved: true } }
  );

  workflowRun.workflowStatus = 'COMPLETED';
  workflowRun.approvalDecision = 'APPROVED';
  workflowRun.approvedBy = userId;
  workflowRun.approvedAt = approvedAt;
  workflowRun.rejectionReason = null;
  await workflowRun.save();

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'PLAN_APPROVED',
    decision: 'APPROVED',
    details: {
      threadId: workflowRun.threadId,
      totalSelectedBudget,
      totalEstimatedRegistrations,
      selectedChannels: selectedDocs.map((doc) => doc.channel),
    },
  });

  await saveMemory({
    userId,
    campaignId: campaign._id.toString(),
    memoryType: MEMORY_TYPES.PAST_DECISION,
    content: `Approved plan for "${campaign.title}" (${campaign.program}) using ${selectedDocs
      .map((doc) => doc.channel)
      .join(', ')} with ${formatInr(totalSelectedBudget)} selected budget and ${totalEstimatedRegistrations} estimated registrations.`,
    metadata: {
      program: campaign.program,
      eventType: campaign.eventType,
      decision: 'APPROVED',
      threadId: workflowRun.threadId,
    },
  });

  const auditLogs = await getCampaignAuditLogs(campaign._id);

  return {
    campaignId: campaign._id.toString(),
    campaignStatus: campaign.status,
    threadId: workflowRun.threadId,
    workflowStatus: workflowRun.workflowStatus,
    approvalDecision: workflowRun.approvalDecision,
    approvedBy: userId,
    approvedAt: workflowRun.approvedAt,
    pendingPlan: workflowRun.pendingPlan,
    auditLogs,
  };
}

/**
 * Resumes a paused LangGraph workflow with a REJECTED decision using the original thread_id.
 */
export async function rejectCampaignWorkflow(campaignId, userId, payload = {}, options = {}) {
  const { graph = campaignHitlGraph } = options;
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
    throw new AppError('Launched campaigns cannot be rejected.', 409);
  }
  if (campaign.status === CAMPAIGN_STATUSES.APPROVED) {
    throw new AppError('Approved campaigns cannot be rejected through this endpoint.', 409);
  }

  const workflowRun = await WorkflowRun.findOne({ campaignId: campaign._id }).sort({
    createdAt: -1,
  });

  if (!workflowRun || workflowRun.workflowStatus !== 'PENDING_APPROVAL') {
    throw new AppError('Workflow is not currently awaiting approval.', 409);
  }

  await assertInterruptWaiting(graph, workflowRun.threadId);

  const rawReason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
  if (rawReason.length > 500) {
    throw new AppError('Rejection reason cannot exceed 500 characters.', 400);
  }
  const rejectionReason = rawReason || 'Plan requires revision.';

  const resumed = await graph.invoke(
    new Command({
      resume: {
        decision: 'REJECTED',
        reason: rejectionReason,
        userId,
      },
    }),
    {
      configurable: {
        thread_id: workflowRun.threadId,
        userId,
      },
    }
  );

  if (resumed.workflowStatus !== 'REJECTED' || resumed.approvalDecision !== 'REJECTED') {
    throw new AppError('LangGraph rejection step did not complete cleanly.', 409);
  }

  const rejectedAt = new Date();
  campaign.status = CAMPAIGN_STATUSES.DRAFT;
  await campaign.save();

  await Recommendation.updateMany(
    { campaignId: campaign._id },
    { $set: { approved: false } }
  );

  workflowRun.workflowStatus = 'REJECTED';
  workflowRun.approvalDecision = 'REJECTED';
  workflowRun.rejectedBy = userId;
  workflowRun.rejectedAt = rejectedAt;
  workflowRun.rejectionReason = rejectionReason;
  await workflowRun.save();

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'PLAN_REJECTED',
    decision: 'REJECTED',
    details: {
      threadId: workflowRun.threadId,
      rejectionReason,
    },
  });

  await saveMemory({
    userId,
    campaignId: campaign._id.toString(),
    memoryType: MEMORY_TYPES.PAST_DECISION,
    content: `Rejected plan for "${campaign.title}" (${campaign.program}): ${rejectionReason}`,
    metadata: {
      program: campaign.program,
      eventType: campaign.eventType,
      decision: 'REJECTED',
      threadId: workflowRun.threadId,
    },
  });

  const auditLogs = await getCampaignAuditLogs(campaign._id);

  return {
    campaignId: campaign._id.toString(),
    campaignStatus: campaign.status,
    threadId: workflowRun.threadId,
    workflowStatus: workflowRun.workflowStatus,
    approvalDecision: workflowRun.approvalDecision,
    rejectedBy: userId,
    rejectedAt: workflowRun.rejectedAt,
    rejectionReason: workflowRun.rejectionReason,
    pendingPlan: workflowRun.pendingPlan,
    auditLogs,
  };
}

/**
 * Retrieves persistent workflow status, approval metadata, and audit history for a campaign.
 */
export async function getCampaignWorkflowStatus(campaignId, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  const [latestRun, recommendationDocs, auditLogs] = await Promise.all([
    WorkflowRun.findOne({ campaignId: campaign._id }).sort({ createdAt: -1 }),
    Recommendation.find({ campaignId: campaign._id }).sort({ createdAt: 1 }),
    getCampaignAuditLogs(campaign._id),
  ]);

  const recommendations = recommendationDocs.map(serializeRecommendation);
  const summary = buildRecommendationsSummary(recommendations, campaign);

  return {
    campaignId: campaign._id.toString(),
    campaignStatus: campaign.status,
    threadId: latestRun?.threadId || null,
    workflowStatus: latestRun?.workflowStatus || 'IDLE',
    approvalDecision: latestRun?.approvalDecision || null,
    approvedBy: latestRun?.approvedBy?.toString() || null,
    approvedAt: latestRun?.approvedAt || null,
    rejectedBy: latestRun?.rejectedBy?.toString() || null,
    rejectedAt: latestRun?.rejectedAt || null,
    rejectionReason: latestRun?.rejectionReason || null,
    pendingPlan: latestRun?.pendingPlan || null,
    validationErrors: latestRun?.validationErrors || [],
    recommendations,
    summary,
    auditLogs,
  };
}
