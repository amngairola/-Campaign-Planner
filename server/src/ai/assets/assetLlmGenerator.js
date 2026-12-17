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

const ASSET_REGENERATORS = {
  [ASSET_TYPES.AD_COPY]: {
    prompt: singleAdCopyPrompt,
    schema: AdCopyContentSchema,
    buildInput: ({ campaignBrief, channel, eventDateTime, memoryContextSummary }) => ({
      channel,
      title: campaignBrief.title,
      eventType: campaignBrief.eventType,
      program: campaignBrief.program,
      eventDateTime,
      audience: campaignBrief.audience,
      memoryContextSummary,
    }),
    parse: (raw, channel) => AdCopyContentSchema.parse({ ...raw, channel }),
  },
  [ASSET_TYPES.LANDING_PAGE]: {
    prompt: landingPagePrompt,
    schema: LandingPageContentSchema,
    buildInput: ({ campaignBrief, eventDateTime, memoryContextSummary }) => ({
      title: campaignBrief.title,
      eventType: campaignBrief.eventType,
      program: campaignBrief.program,
      eventDateTime,
      audience: campaignBrief.audience,
      registrationGoal: campaignBrief.registrationGoal,
      memoryContextSummary,
    }),
    parse: (raw) => LandingPageContentSchema.parse(raw),
  },
  [ASSET_TYPES.REGISTRATION_FORM]: {
    prompt: registrationFormPrompt,
    schema: RegistrationFormContentSchema,
    buildInput: ({ campaignBrief, eventDateTime }) => ({
      title: campaignBrief.title,
      program: campaignBrief.program,
      eventDateTime,
      audience: campaignBrief.audience,
    }),
    parse: (raw) => RegistrationFormContentSchema.parse(raw),
  },
};

export async function regenerateSingleAsset(
  { campaignBrief, assetType, channel, memoryContext },
  options = {}
) {
  const config = ASSET_REGENERATORS[assetType];
  if (!config) {
    throw new Error(`Unsupported asset type: ${assetType}`);
  }

  const model = options.model || createGeminiModel(options);
  const structuredModel = model.withStructuredOutput(config.schema);
  const raw = await config.prompt.pipe(structuredModel).invoke(
    config.buildInput({
      campaignBrief,
      channel,
      eventDateTime: formatBriefDateTime(campaignBrief),
      memoryContextSummary: formatMemoryContextForPrompt(memoryContext),
    })
  );

  const content = config.parse(raw, channel);
  const errors = validateAssetForApproval(assetType, channel, content);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }

  return {
    provider: 'llm',
    content,
  };
}
