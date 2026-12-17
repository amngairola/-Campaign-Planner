import mongoose from 'mongoose';
import { generateRecommendations } from '../ai/generators/generatorInterface.js';
import {
  calculateEstimatedRegistrations,
  RecommendationListSchema,
  ZERO_BUDGET_CHANNELS,
} from '../ai/schemas.js';
import Recommendation from '../models/Recommendation.js';
import { CAMPAIGN_STATUSES } from '../utils/campaignConstants.js';
import { formatInr } from '../utils/currency.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';
import { findOwnedCampaignOrThrow } from './campaignService.js';

export function serializeRecommendation(doc) {
  const { approved: _approved, ...json } = doc.toJSON();
  return json;
}

function validateRecommendationUpdateInput(payload = {}) {
  const updates = {};

  if (Object.hasOwn(payload, 'selected')) {
    if (typeof payload.selected !== 'boolean') {
      throw new AppError('Selected must be a boolean.', 400);
    }
    updates.selected = payload.selected;
  }

  if (Object.hasOwn(payload, 'budget')) {
    const nextBudget = Number(payload.budget);
    if (!Number.isFinite(nextBudget) || nextBudget < 0) {
      throw new AppError('Budget must be a non-negative number.', 400);
    }
    updates.budget = Math.round(nextBudget);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('Provide budget or selected to update.', 400);
  }

  return updates;
}

export function buildRecommendationsSummary(recommendations, campaign) {
  const selectedItems = recommendations.filter((item) => item.selected);
  const totalSelectedBudget = selectedItems.reduce((sum, item) => sum + item.budget, 0);
  const totalAllocatedBudget = recommendations.reduce((sum, item) => sum + item.budget, 0);
  const totalEstimatedRegistrations = selectedItems.reduce(
    (sum, item) => sum + item.estimatedRegistrations,
    0
  );

  return {
    count: recommendations.length,
    selectedCount: selectedItems.length,
    totalSelectedBudget,
    totalAllocatedBudget,
    totalEstimatedRegistrations,
    paidBudgetLimit: campaign.paidBudget,
    registrationGoal: campaign.registrationGoal,
  };
}

/**
 * Checks whether recommendations can be generated or overwritten for a campaign.
 */
export async function assertCanGenerateRecommendations(campaign, regenerate = false) {
  if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED || campaign.launchStatus === 'LAUNCHED') {
    throw new AppError(
      'Launched campaigns are locked and recommendations cannot be regenerated.',
      409
    );
  }

  const isCampaignApproved = campaign.status === CAMPAIGN_STATUSES.APPROVED;
  const approvedExistingCount = await Recommendation.countDocuments({
    campaignId: campaign._id,
    approved: true,
  });

  if ((isCampaignApproved || approvedExistingCount > 0) && !regenerate) {
    throw new AppError(
      'Approved campaign recommendations already exist. Pass regenerate=true to explicitly overwrite them.',
      409
    );
  }
}

/**
 * Validates and persists generated recommendations in MongoDB, enforcing
 * Zod structure and the campaign's paidBudget limit.
 */
export async function persistGeneratedRecommendations(
  campaign,
  rawRecommendations,
  provider,
  userId
) {
  const validatedRecommendations = RecommendationListSchema.parse(rawRecommendations);

  const totalPaid = validatedRecommendations
    .filter((item) => !ZERO_BUDGET_CHANNELS.has(item.channel))
    .reduce((sum, item) => sum + item.budget, 0);

  if (totalPaid > campaign.paidBudget) {
    throw new AppError('Generated recommendation budgets exceed the campaign paid budget.', 400);
  }

  await Recommendation.deleteMany({ campaignId: campaign._id });

  const docsToInsert = validatedRecommendations.map((item) => ({
    ...item,
    campaignId: campaign._id,
    createdBy: userId,
    selected: false,
    approved: false,
    provider: provider || 'template',
  }));

  const inserted = await Recommendation.insertMany(docsToInsert);
  return inserted.map(serializeRecommendation);
}

/**
 * Generates and persists 4-6 validated recommendations for an owned campaign.
 * Prevents overwriting existing approved data unless explicit regeneration is requested.
 */
export async function generateCampaignRecommendations(campaignId, userId, options = {}) {
  const { regenerate = false, aiOptions = {} } = options;
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  await assertCanGenerateRecommendations(campaign, regenerate);

  const aiResult = await generateRecommendations(campaign.toJSON(), aiOptions);
  const recommendations = await persistGeneratedRecommendations(
    campaign,
    aiResult.recommendations,
    aiResult.provider,
    userId
  );

  return {
    recommendations,
    provider: aiResult.provider,
    fallbackUsed: Boolean(aiResult.fallbackUsed),
    summary: buildRecommendationsSummary(recommendations, campaign),
  };
}

export async function getCampaignRecommendations(campaignId, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);
  const docs = await Recommendation.find({ campaignId: campaign._id }).sort({ createdAt: 1 });
  const recommendations = docs.map(serializeRecommendation);

  return {
    recommendations,
    summary: buildRecommendationsSummary(recommendations, campaign),
  };
}

/**
 * Updates selection or budget on a single recommendation while enforcing
 * ownership, zero-budget channel rules, and the campaign paidBudget limit.
 */
export async function updateCampaignRecommendation(
  campaignId,
  recommendationId,
  payload,
  userId
) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  if (
    campaign.status === CAMPAIGN_STATUSES.APPROVED ||
    campaign.status === CAMPAIGN_STATUSES.LAUNCHED ||
    campaign.launchStatus === 'LAUNCHED'
  ) {
    throw new AppError(
      'Recommendations cannot be modified once the campaign plan is approved or launched.',
      409
    );
  }

  if (!mongoose.isValidObjectId(recommendationId)) {
    throw new AppError('Invalid recommendation identifier.', 400);
  }

  const recommendation = await Recommendation.findOne({
    _id: recommendationId,
    campaignId: campaign._id,
    createdBy: userId,
  });

  if (!recommendation) {
    throw new AppError('Recommendation not found.', 404);
  }

  const validatedUpdates = validateRecommendationUpdateInput(payload);
  let hasChange = false;

  if (Object.hasOwn(validatedUpdates, 'selected')) {
    recommendation.selected = validatedUpdates.selected;
    hasChange = true;
  }

  if (Object.hasOwn(validatedUpdates, 'budget')) {
    const normalizedBudget = validatedUpdates.budget;
    if (ZERO_BUDGET_CHANNELS.has(recommendation.channel) && normalizedBudget > 0) {
      throw new AppError(
        `${recommendation.channel} recommendations must have a zero paid budget.`,
        400
      );
    }

    const otherPaidDocs = await Recommendation.find({
      campaignId: campaign._id,
      _id: { $ne: recommendation._id },
      channel: { $nin: Array.from(ZERO_BUDGET_CHANNELS) },
    });

    const otherPaidTotal = otherPaidDocs.reduce((sum, doc) => sum + doc.budget, 0);
    if (otherPaidTotal + normalizedBudget > campaign.paidBudget) {
      throw new AppError(
        `Total paid recommendation budget cannot exceed the campaign paid budget (${formatInr(campaign.paidBudget)}).`,
        400
      );
    }

    recommendation.budget = normalizedBudget;
    recommendation.estimatedRegistrations = calculateEstimatedRegistrations(
      normalizedBudget,
      recommendation.costPerRegistration
    );
    hasChange = true;
  }

  if (!hasChange) {
    throw new AppError('Provide budget or selected to update.', 400);
  }

  await recommendation.save();

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'RECOMMENDATION_UPDATED',
    decision: 'NONE',
    details: {
      recommendationId: recommendation._id.toString(),
      channel: recommendation.channel,
      selected: recommendation.selected,
      budget: recommendation.budget,
      estimatedRegistrations: recommendation.estimatedRegistrations,
    },
  });

  const allDocs = await Recommendation.find({ campaignId: campaign._id }).sort({ createdAt: 1 });
  const recommendations = allDocs.map(serializeRecommendation);

  return {
    recommendation: serializeRecommendation(recommendation),
    summary: buildRecommendationsSummary(recommendations, campaign),
  };
}
