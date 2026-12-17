import { runWithProviderFallback } from '../generators/generatorInterface.js';
import * as assetLlmGenerator from './assetLlmGenerator.js';
import * as assetTemplateGenerator from './assetTemplateGenerator.js';

function formatAssetResult(result, defaultProvider, fallbackUsed, fallbackReason) {
  return {
    assets: result.assets,
    provider: result.provider || defaultProvider,
    fallbackUsed,
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}

function formatSingleAssetResult(result, defaultProvider, fallbackUsed, fallbackReason) {
  return {
    content: result.content,
    provider: result.provider || defaultProvider,
    fallbackUsed,
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}

/**
 * Generates full Campaign Asset Studio assets (Ad Copy, Landing Page, Registration Form)
 * with graceful fallback from Gemini LLM to the offline template generator.
 */
export async function generateCampaignAssets(input, options = {}) {
  const llmImpl = options.llmGenerator || assetLlmGenerator;
  const templateImpl = options.templateGenerator || assetTemplateGenerator;

  return runWithProviderFallback({
    explicitProvider: options.provider,
    logPrefix: '[AI Assets] LLM asset generation',
    runLlm: () => llmImpl.generateCampaignAssets(input, options),
    runTemplate: () => templateImpl.generateCampaignAssets(input, options),
    formatResult: formatAssetResult,
  });
}

/**
 * Regenerates a single Campaign Asset with automatic fallback to the offline template generator.
 */
export async function regenerateSingleCampaignAsset(input, options = {}) {
  const llmImpl = options.llmGenerator || assetLlmGenerator;
  const templateImpl = options.templateGenerator || assetTemplateGenerator;

  return runWithProviderFallback({
    explicitProvider: options.provider,
    logPrefix: '[AI Assets] LLM single-asset regeneration',
    runLlm: () => llmImpl.regenerateSingleAsset(input, options),
    runTemplate: () => templateImpl.regenerateSingleAsset(input, options),
    formatResult: formatSingleAssetResult,
  });
}
