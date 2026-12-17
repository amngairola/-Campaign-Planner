import { getEnvConfig } from '../../config/env.js';
import * as llmGenerator from './llmGenerator.js';
import * as templateGenerator from './templateGenerator.js';

export const AI_PROVIDERS = Object.freeze({
  TEMPLATE: 'template',
  LLM: 'llm',
});

/**
 * Resolves the configured recommendation generator provider.
 */
export function resolveProvider(explicitProvider) {
  const configured = (explicitProvider || getEnvConfig().aiProvider || AI_PROVIDERS.TEMPLATE)
    .toString()
    .trim()
    .toLowerCase();

  return configured === AI_PROVIDERS.LLM ? AI_PROVIDERS.LLM : AI_PROVIDERS.TEMPLATE;
}

/**
 * Common recommendation generation interface supporting multiple providers
 * with automatic graceful fallback to the offline template generator.
 */
export async function generateRecommendations(campaignBrief, options = {}) {
  const provider = resolveProvider(options.provider);
  const llmImpl = options.llmGenerator || llmGenerator;
  const templateImpl = options.templateGenerator || templateGenerator;

  if (provider === AI_PROVIDERS.LLM) {
    try {
      const result = await llmImpl.generateRecommendations(campaignBrief, options);
      return {
        recommendations: result.recommendations,
        provider: result.provider || AI_PROVIDERS.LLM,
        fallbackUsed: false,
      };
    } catch (error) {
      console.warn(
        `[AI] LLM recommendation generation failed (${error.message}). Falling back to template generator.`
      );
      const fallbackResult = await templateImpl.generateRecommendations(campaignBrief, options);
      return {
        recommendations: fallbackResult.recommendations,
        provider: fallbackResult.provider || AI_PROVIDERS.TEMPLATE,
        fallbackUsed: true,
        fallbackReason: error.message,
      };
    }
  }

  const result = await templateImpl.generateRecommendations(campaignBrief, options);
  return {
    recommendations: result.recommendations,
    provider: result.provider || AI_PROVIDERS.TEMPLATE,
    fallbackUsed: false,
  };
}
