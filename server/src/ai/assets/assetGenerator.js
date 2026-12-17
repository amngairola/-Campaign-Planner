import { AI_PROVIDERS, resolveProvider } from '../generators/generatorInterface.js';
import * as assetLlmGenerator from './assetLlmGenerator.js';
import * as assetTemplateGenerator from './assetTemplateGenerator.js';

/**
 * Generates full Campaign Asset Studio assets (Ad Copy, Landing Page, Registration Form)
 * with graceful fallback from Gemini LLM to offline template generator.
 */
export async function generateCampaignAssets(input, options = {}) {
  const provider = resolveProvider(options.provider);
  const llmImpl = options.llmGenerator || assetLlmGenerator;
  const templateImpl = options.templateGenerator || assetTemplateGenerator;

  if (provider === AI_PROVIDERS.LLM) {
    try {
      const result = await llmImpl.generateCampaignAssets(input, options);
      return {
        assets: result.assets,
        provider: result.provider || AI_PROVIDERS.LLM,
        fallbackUsed: false,
      };
    } catch (error) {
      console.warn(
        `[AI Assets] LLM asset generation failed (${error.message}). Falling back to template generator.`
      );
      const fallbackResult = await templateImpl.generateCampaignAssets(input, options);
      return {
        assets: fallbackResult.assets,
        provider: fallbackResult.provider || AI_PROVIDERS.TEMPLATE,
        fallbackUsed: true,
        fallbackReason: error.message,
      };
    }
  }

  const result = await templateImpl.generateCampaignAssets(input, options);
  return {
    assets: result.assets,
    provider: result.provider || AI_PROVIDERS.TEMPLATE,
    fallbackUsed: false,
  };
}

/**
 * Regenerates a single Campaign Asset with automatic fallback to template generator.
 */
export async function regenerateSingleCampaignAsset(input, options = {}) {
  const provider = resolveProvider(options.provider);
  const llmImpl = options.llmGenerator || assetLlmGenerator;
  const templateImpl = options.templateGenerator || assetTemplateGenerator;

  if (provider === AI_PROVIDERS.LLM) {
    try {
      const result = await llmImpl.regenerateSingleAsset(input, options);
      return {
        content: result.content,
        provider: result.provider || AI_PROVIDERS.LLM,
        fallbackUsed: false,
      };
    } catch (error) {
      console.warn(
        `[AI Assets] LLM single-asset regeneration failed (${error.message}). Falling back to template generator.`
      );
      const fallbackResult = await templateImpl.regenerateSingleAsset(input, options);
      return {
        content: fallbackResult.content,
        provider: fallbackResult.provider || AI_PROVIDERS.TEMPLATE,
        fallbackUsed: true,
        fallbackReason: error.message,
      };
    }
  }

  const result = await templateImpl.regenerateSingleAsset(input, options);
  return {
    content: result.content,
    provider: result.provider || AI_PROVIDERS.TEMPLATE,
    fallbackUsed: false,
  };
}
