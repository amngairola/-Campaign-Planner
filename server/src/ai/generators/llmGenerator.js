import { createGeminiModel } from '../llm.js';
import { formatMemoryContextForPrompt, recommendationPrompt } from '../prompts.js';
import {
  LlmRecommendationsEnvelopeSchema,
  validateAndNormalizeRecommendations,
} from '../schemas.js';
import { formatBriefDate } from '../utils/briefFormatting.js';

/**
 * Generates 4-6 structured campaign recommendations using LangChain.js + Gemini,
 * then validates and applies deterministic JavaScript budget/registration rules.
 */
export async function generateRecommendations(campaignBrief, options = {}) {
  const model = options.model || createGeminiModel(options);
  const structuredModel = model.withStructuredOutput(LlmRecommendationsEnvelopeSchema);
  const chain = recommendationPrompt.pipe(structuredModel);

  const eventDate = formatBriefDate(campaignBrief?.eventDate, '');

  const rawResponse = await chain.invoke({
    title: campaignBrief.title,
    eventType: campaignBrief.eventType,
    program: campaignBrief.program,
    eventDate,
    eventTime: campaignBrief.eventTime,
    audience: campaignBrief.audience,
    registrationGoal: campaignBrief.registrationGoal,
    paidBudget: campaignBrief.paidBudget,
    memoryContextSummary: formatMemoryContextForPrompt(options.memoryContext),
  });

  const recommendations = validateAndNormalizeRecommendations(rawResponse, campaignBrief);

  return {
    provider: 'llm',
    recommendations,
  };
}
