import { createGeminiModel } from '../llm.js';
import { formatMemoryContextForPrompt } from '../prompts.js';
import { formatBriefDateTime } from '../utils/briefFormatting.js';
import {
  assetBundlePrompt,
  landingPagePrompt,
  registrationFormPrompt,
  singleAdCopyPrompt,
} from './assetPrompts.js';
import {
  ASSET_TYPES,
  AdCopyContentSchema,
  LandingPageContentSchema,
  LlmAssetBundleSchema,
  RegistrationFormContentSchema,
  validateAssetForApproval,
} from './assetSchemas.js';

/**
 * Generates full campaign assets via LangChain.js + Gemini structured output
 * and validates all required fields, Google limits, consent, and policy rules.
 */
export async function generateCampaignAssets(
  { campaignBrief, selectedRecommendations, memoryContext },
  options = {}
) {
  const model = options.model || createGeminiModel(options);
  const structuredModel = model.withStructuredOutput(LlmAssetBundleSchema);
  const chain = assetBundlePrompt.pipe(structuredModel);

  const selectedChannels = selectedRecommendations.map((r) => r.channel);

  const rawBundle = await chain.invoke({
    title: campaignBrief.title,
    eventType: campaignBrief.eventType,
    program: campaignBrief.program,
    eventDateTime: formatBriefDateTime(campaignBrief),
    audience: campaignBrief.audience,
    registrationGoal: campaignBrief.registrationGoal,
    selectedChannels: selectedChannels.join(', '),
    memoryContextSummary: formatMemoryContextForPrompt(memoryContext),
  });

  const parsedBundle = LlmAssetBundleSchema.parse(rawBundle);

  // Ensure every selected channel has a matching validated ad copy asset
  const adCopies = selectedChannels.map((channel) => {
    const match = parsedBundle.adCopies.find((item) => item.channel === channel);
    if (!match) {
      throw new Error(`LLM output missed ad copy for selected channel: ${channel}`);
    }
    const errors = validateAssetForApproval(ASSET_TYPES.AD_COPY, channel, match);
    if (errors.length > 0) {
      throw new Error(errors[0]);
    }
    return match;
  });

  const lpErrors = validateAssetForApproval(
    ASSET_TYPES.LANDING_PAGE,
    null,
    parsedBundle.landingPage
  );
  if (lpErrors.length > 0) {
    throw new Error(lpErrors[0]);
  }

  const rfErrors = validateAssetForApproval(
    ASSET_TYPES.REGISTRATION_FORM,
    null,
    parsedBundle.registrationForm
  );
  if (rfErrors.length > 0) {
    throw new Error(rfErrors[0]);
  }

  return {
    provider: 'llm',
    assets: {
      adCopies,
      landingPage: parsedBundle.landingPage,
      registrationForm: parsedBundle.registrationForm,
    },
  };
}

export async function regenerateSingleAsset(
  { campaignBrief, assetType, channel, memoryContext },
  options = {}
) {
  const model = options.model || createGeminiModel(options);
  const eventDateTime = formatBriefDateTime(campaignBrief);
  const memoryContextSummary = formatMemoryContextForPrompt(memoryContext);

  let content;
  if (assetType === ASSET_TYPES.AD_COPY) {
    const structuredModel = model.withStructuredOutput(AdCopyContentSchema);
    const raw = await singleAdCopyPrompt.pipe(structuredModel).invoke({
      channel,
      title: campaignBrief.title,
      eventType: campaignBrief.eventType,
      program: campaignBrief.program,
      eventDateTime,
      audience: campaignBrief.audience,
      memoryContextSummary,
    });
    content = AdCopyContentSchema.parse({ ...raw, channel });
  } else if (assetType === ASSET_TYPES.LANDING_PAGE) {
    const structuredModel = model.withStructuredOutput(LandingPageContentSchema);
    const raw = await landingPagePrompt.pipe(structuredModel).invoke({
      title: campaignBrief.title,
      eventType: campaignBrief.eventType,
      program: campaignBrief.program,
      eventDateTime,
      audience: campaignBrief.audience,
      registrationGoal: campaignBrief.registrationGoal,
      memoryContextSummary,
    });
    content = LandingPageContentSchema.parse(raw);
  } else if (assetType === ASSET_TYPES.REGISTRATION_FORM) {
    const structuredModel = model.withStructuredOutput(RegistrationFormContentSchema);
    const raw = await registrationFormPrompt.pipe(structuredModel).invoke({
      title: campaignBrief.title,
      program: campaignBrief.program,
      eventDateTime,
      audience: campaignBrief.audience,
    });
    content = RegistrationFormContentSchema.parse(raw);
  } else {
    throw new Error(`Unsupported asset type: ${assetType}`);
  }

  const errors = validateAssetForApproval(assetType, channel, content);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }

  return {
    provider: 'llm',
    content,
  };
}
