import { z } from 'zod';

export const RECOMMENDATION_CHANNELS = Object.freeze([
  'META',
  'LINKEDIN',
  'GOOGLE_SEARCH',
  'RETARGETING',
  'ORGANIC',
  'EMAIL',
]);

export const ZERO_BUDGET_CHANNELS = new Set(['ORGANIC', 'EMAIL']);

export const ChannelEnum = z.enum(RECOMMENDATION_CHANNELS);

export const RawRecommendationItemSchema = z.object({
  channel: ChannelEnum,
  audience: z.string().trim().min(5, 'Target audience must be at least 5 characters.').max(300),
  reason: z.string().trim().min(10, 'Recommendation reason must be at least 10 characters.').max(600),
  budget: z.number().finite().min(0, 'Budget cannot be negative.'),
  costPerRegistration: z.number().finite().min(0.01, 'Cost per registration must be greater than 0.'),
  estimatedRegistrations: z.number().int().min(0).optional(),
  selected: z.boolean().optional(),
});

export const LlmRecommendationsEnvelopeSchema = z.object({
  recommendations: z
    .array(RawRecommendationItemSchema)
    .min(4, 'At least 4 recommendations are required.')
    .max(6, 'At most 6 recommendations are allowed.'),
});

export const RecommendationItemSchema = z.object({
  channel: ChannelEnum,
  audience: z.string().trim().min(5).max(300),
  reason: z.string().trim().min(10).max(600),
  budget: z.number().finite().min(0),
  costPerRegistration: z.number().finite().min(0.01),
  estimatedRegistrations: z.number().int().min(0),
  selected: z.boolean().default(false),
});

export const RecommendationListSchema = z
  .array(RecommendationItemSchema)
  .min(4, 'Generated output must contain between 4 and 6 recommendations.')
  .max(6, 'Generated output must contain between 4 and 6 recommendations.');

/**
 * Computes estimated registrations deterministically from budget and costPerRegistration.
 */
export function calculateEstimatedRegistrations(budget, costPerRegistration) {
  if (!Number.isFinite(budget) || budget <= 0) return 0;
  if (!Number.isFinite(costPerRegistration) || costPerRegistration <= 0) return 0;
  return Math.floor(budget / costPerRegistration);
}

/**
 * Validates raw generator output with Zod and applies deterministic business rules:
 * - Forces ORGANIC and EMAIL paid budgets to 0 (unless allowPaidForZeroChannels is true).
 * - Scales paid channel budgets so total paid budget never exceeds campaignBrief.paidBudget.
 * - Computes estimatedRegistrations = Math.floor(budget / costPerRegistration).
 * - Forces selected = false so the LLM never controls approval/selection state.
 */
export function validateAndNormalizeRecommendations(
  rawResponse,
  campaignBrief,
  options = {}
) {
  const { allowPaidForZeroChannels = false } = options;
  const maxPaidBudget = Math.max(0, Number(campaignBrief?.paidBudget) || 0);

  const rawArray = Array.isArray(rawResponse) ? rawResponse : rawResponse?.recommendations;
  const parsedRaw = z
    .array(RawRecommendationItemSchema)
    .min(4, 'Must generate at least 4 recommendations.')
    .max(6, 'Must generate at most 6 recommendations.')
    .parse(rawArray);

  // Enforce zero paid budget for ORGANIC and EMAIL by default
  const normalizedBudgets = parsedRaw.map((item) => {
    const isZeroBudgetChannel = ZERO_BUDGET_CHANNELS.has(item.channel);
    const budget =
      isZeroBudgetChannel && !allowPaidForZeroChannels
        ? 0
        : Math.max(0, Math.round(item.budget));
    const costPerRegistration = Math.max(1, Math.round(item.costPerRegistration));
    return {
      ...item,
      budget,
      costPerRegistration,
    };
  });

  // Cap total paid budget so sum(paid) <= campaignBrief.paidBudget
  const paidIndices = normalizedBudgets
    .map((item, idx) => (!ZERO_BUDGET_CHANNELS.has(item.channel) || allowPaidForZeroChannels ? idx : -1))
    .filter((idx) => idx !== -1);

  const proposedPaidTotal = paidIndices.reduce(
    (sum, idx) => sum + normalizedBudgets[idx].budget,
    0
  );

  if (proposedPaidTotal > maxPaidBudget) {
    if (maxPaidBudget === 0) {
      for (const idx of paidIndices) {
        normalizedBudgets[idx].budget = 0;
      }
    } else {
      const scale = maxPaidBudget / proposedPaidTotal;
      for (const idx of paidIndices) {
        normalizedBudgets[idx].budget = Math.floor(normalizedBudgets[idx].budget * scale);
      }
    }
  }

  const finalRecommendations = normalizedBudgets.map((item) => ({
    channel: item.channel,
    audience: item.audience.trim(),
    reason: item.reason.trim(),
    budget: item.budget,
    costPerRegistration: item.costPerRegistration,
    estimatedRegistrations: calculateEstimatedRegistrations(item.budget, item.costPerRegistration),
    selected: false,
  }));

  return RecommendationListSchema.parse(finalRecommendations);
}
