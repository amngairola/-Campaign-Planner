import { getEnvConfig } from '../../config/env.js';
import * as llmGenerator from './llmGenerator.js';
import * as templateGenerator from './templateGenerator.js';

export const AI_PROVIDERS = Object.freeze({
  TEMPLATE: 'template',
  LLM: 'llm',
});

export function resolveProvider(explicitProvider) {
  const configured = (explicitProvider || getEnvConfig().aiProvider || AI_PROVIDERS.TEMPLATE)
    .toString()
    .trim()
    .toLowerCase();

  return configured === AI_PROVIDERS.LLM ? AI_PROVIDERS.LLM : AI_PROVIDERS.TEMPLATE;
}

/**
 * Runs the configured AI provider (`llm` or `template`) and falls back to the
 * offline template implementation whenever the LLM call fails or rejects output.
 */
export async function runWithProviderFallback({
  explicitProvider,
  logPrefix,
  runLlm,
  runTemplate,
  formatResult,
}) {
  const provider = resolveProvider(explicitProvider);

  if (provider === AI_PROVIDERS.LLM) {
    try {
      const result = await runLlm();
      return formatResult(result, AI_PROVIDERS.LLM, false, undefined);
    } catch (error) {
      console.warn(
        `${logPrefix} failed (${error.message}). Falling back to template generator.`
      );
      const fallbackResult = await runTemplate();
      return formatResult(fallbackResult, AI_PROVIDERS.TEMPLATE, true, error.message);
    }
  }

  const result = await runTemplate();
  return formatResult(result, AI_PROVIDERS.TEMPLATE, false, undefined);
}

/**
 * Generates 4-6 campaign channel recommendations using the configured provider.
 */
export async function generateRecommendations(campaignBrief, options = {}) {
  const llmImpl = options.llmGenerator || llmGenerator;
  const templateImpl = options.templateGenerator || templateGenerator;

  return runWithProviderFallback({
    explicitProvider: options.provider,
    logPrefix: '[AI] LLM recommendation generation',
    runLlm: () => llmImpl.generateRecommendations(campaignBrief, options),
    runTemplate: () => templateImpl.generateRecommendations(campaignBrief, options),
    formatResult: (result, defaultProvider, fallbackUsed, fallbackReason) => ({
      recommendations: result.recommendations,
      provider: result.provider || defaultProvider,
      fallbackUsed,
      ...(fallbackReason ? { fallbackReason } : {}),
    }),
  });
}
