import mongoose from 'mongoose';
import {
  generateCampaignAssets,
  regenerateSingleCampaignAsset,
} from '../ai/assets/assetGenerator.js';
import {
  ASSET_STATUSES,
  ASSET_TYPES,
  validateAssetForApproval,
} from '../ai/assets/assetSchemas.js';
import CampaignAsset from '../models/CampaignAsset.js';
import Recommendation from '../models/Recommendation.js';
import { CAMPAIGN_STATUSES } from '../utils/campaignConstants.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';
import { findOwnedCampaignOrThrow } from './campaignService.js';
import { loadRelevantMemoriesForWorkflow } from './memoryService.js';

export function serializeAsset(doc) {
  const json = doc.toJSON();
  json.validationErrors = validateAssetForApproval(doc.assetType, doc.channel, doc.content);
  return json;
}

function assertCampaignApproved(campaign) {
  if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED || campaign.launchStatus === 'LAUNCHED') {
    throw new AppError(
      'Launched campaigns are locked and their assets cannot be modified or regenerated.',
      409
    );
  }
  if (campaign.status !== CAMPAIGN_STATUSES.APPROVED) {
    throw new AppError(
      'Assets can only be generated or approved after the campaign plan has been approved.',
      409
    );
  }
}

async function findOwnedAssetOrThrow(campaignId, assetId, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  if (!mongoose.isValidObjectId(assetId)) {
    throw new AppError('Invalid asset identifier.', 400);
  }

  const asset = await CampaignAsset.findOne({
    _id: assetId,
    campaignId: campaign._id,
    userId,
  });

  if (!asset) {
    throw new AppError('Campaign asset not found.', 404);
  }

  return { campaign, asset };
}

async function upsertAssetSlot({ campaignId, userId, assetType, channel, content, provider }) {
  const existing = await CampaignAsset.findOne({
    campaignId,
    assetType,
    channel: channel || null,
  });

  if (!existing) {
    const created = await CampaignAsset.create({
      campaignId,
      userId,
      assetType,
      channel: channel || null,
      content,
      status: ASSET_STATUSES.DRAFT,
      version: 1,
      provider: provider || 'template',
    });
    return created;
  }

  if (existing.status === ASSET_STATUSES.APPROVED && existing.approvedAt && existing.approvedBy) {
    existing.approvalHistory.push({
      version: existing.version,
      approvedAt: existing.approvedAt,
      approvedBy: existing.approvedBy,
      content: existing.content,
    });
  }

  existing.version += 1;
  existing.status = ASSET_STATUSES.DRAFT;
  existing.approvedAt = null;
  existing.approvedBy = null;
  existing.content = content;
  existing.provider = provider || 'template';
  await existing.save();
  return existing;
}

function sanitizeEditableContent(asset, incomingContent) {
  if (!incomingContent || typeof incomingContent !== 'object' || Array.isArray(incomingContent)) {
    throw new AppError('Asset content payload must be a valid object.', 400);
  }

  if (asset.assetType === ASSET_TYPES.AD_COPY) {
    return {
      ...asset.content,
      ...incomingContent,
      channel: asset.channel, // Prevent mutating asset channel slot
    };
  }

  if (asset.assetType === ASSET_TYPES.LANDING_PAGE) {
    return {
      ...asset.content,
      ...incomingContent,
      registrationSection: {
        ...(asset.content?.registrationSection || {}),
        ...(incomingContent.registrationSection &&
        typeof incomingContent.registrationSection === 'object'
          ? incomingContent.registrationSection
          : {}),
      },
    };
  }

  if (asset.assetType === ASSET_TYPES.REGISTRATION_FORM) {
    return {
      ...asset.content,
      ...incomingContent,
    };
  }

  return incomingContent;
}

/**
 * Generates Ad Copy (per selected channel), Landing Page, and Registration Form assets
 * for an approved campaign plan.
 */
export async function generateAssetsForCampaign(campaignId, userId, options = {}) {
  const { regenerate = false, aiOptions = {} } = options;
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);
  assertCampaignApproved(campaign);

  const approvedAssetsCount = await CampaignAsset.countDocuments({
    campaignId: campaign._id,
    status: ASSET_STATUSES.APPROVED,
  });

  if (approvedAssetsCount > 0 && !regenerate) {
    throw new AppError(
      'Approved assets already exist for this campaign. Pass regenerate=true or regenerate individual assets.',
      409
    );
  }

  const selectedRecommendations = await Recommendation.find({
    campaignId: campaign._id,
    selected: true,
  }).sort({ createdAt: 1 });

  if (selectedRecommendations.length === 0) {
    throw new AppError(
      'At least one selected recommendation is required before generating assets.',
      400
    );
  }

  const campaignBrief = campaign.toJSON();
  const memoryContext = await loadRelevantMemoriesForWorkflow({
    userId,
    campaignBrief,
  });

  const aiResult = await generateCampaignAssets(
    {
      campaignBrief,
      selectedRecommendations: selectedRecommendations.map((r) => r.toJSON()),
      memoryContext,
    },
    aiOptions
  );

  const savedDocs = [];
  for (const adCopy of aiResult.assets.adCopies) {
    const doc = await upsertAssetSlot({
      campaignId: campaign._id,
      userId,
      assetType: ASSET_TYPES.AD_COPY,
      channel: adCopy.channel,
      content: adCopy,
      provider: aiResult.provider,
    });
    savedDocs.push(doc);
  }

  const landingPageDoc = await upsertAssetSlot({
    campaignId: campaign._id,
    userId,
    assetType: ASSET_TYPES.LANDING_PAGE,
    channel: null,
    content: aiResult.assets.landingPage,
    provider: aiResult.provider,
  });
  savedDocs.push(landingPageDoc);

  const registrationFormDoc = await upsertAssetSlot({
    campaignId: campaign._id,
    userId,
    assetType: ASSET_TYPES.REGISTRATION_FORM,
    channel: null,
    content: aiResult.assets.registrationForm,
    provider: aiResult.provider,
  });
  savedDocs.push(registrationFormDoc);

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'ASSETS_GENERATED',
    decision: 'NONE',
    details: {
      provider: aiResult.provider,
      fallbackUsed: Boolean(aiResult.fallbackUsed),
      assetCount: savedDocs.length,
      channels: aiResult.assets.adCopies.map((a) => a.channel),
    },
  });

  return {
    provider: aiResult.provider,
    fallbackUsed: Boolean(aiResult.fallbackUsed),
    assets: savedDocs.map(serializeAsset),
  };
}

export async function listAssetsForCampaign(campaignId, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);
  const docs = await CampaignAsset.find({
    campaignId: campaign._id,
    userId,
  }).sort({ assetType: 1, channel: 1, createdAt: 1 });

  return docs.map(serializeAsset);
}

/**
 * Updates draft asset content. Approved assets cannot be edited directly.
 */
export async function updateCampaignAsset(campaignId, assetId, payload, userId) {
  const { campaign, asset } = await findOwnedAssetOrThrow(campaignId, assetId, userId);
  assertCampaignApproved(campaign);

  if (asset.status === ASSET_STATUSES.APPROVED) {
    throw new AppError(
      'Approved assets cannot be modified directly. Regenerate the asset to create a new draft version.',
      409
    );
  }

  const nextContent = sanitizeEditableContent(asset, payload?.content);
  asset.content = nextContent;
  asset.markModified('content');
  await asset.save();

  const serialized = serializeAsset(asset);

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'ASSET_EDITED',
    decision: 'NONE',
    details: {
      assetId: asset._id.toString(),
      assetType: asset.assetType,
      channel: asset.channel,
      version: asset.version,
      validationErrors: serialized.validationErrors,
    },
  });

  return serialized;
}

/**
 * Regenerates a single asset, preserving approval history and incrementing version.
 */
export async function regenerateCampaignAsset(campaignId, assetId, userId, options = {}) {
  const { campaign, asset } = await findOwnedAssetOrThrow(campaignId, assetId, userId);
  assertCampaignApproved(campaign);

  const campaignBrief = campaign.toJSON();
  const [selectedRec, memoryContext] = await Promise.all([
    asset.assetType === ASSET_TYPES.AD_COPY && asset.channel
      ? Recommendation.findOne({ campaignId: campaign._id, channel: asset.channel })
      : Promise.resolve(null),
    loadRelevantMemoriesForWorkflow({ userId, campaignBrief }),
  ]);

  const aiResult = await regenerateSingleCampaignAsset(
    {
      campaignBrief,
      assetType: asset.assetType,
      channel: asset.channel,
      targetAudience: selectedRec?.audience || campaignBrief.audience,
      memoryContext,
    },
    options.aiOptions || {}
  );

  if (asset.status === ASSET_STATUSES.APPROVED && asset.approvedAt && asset.approvedBy) {
    asset.approvalHistory.push({
      version: asset.version,
      approvedAt: asset.approvedAt,
      approvedBy: asset.approvedBy,
      content: asset.content,
    });
  }

  asset.version += 1;
  asset.status = ASSET_STATUSES.DRAFT;
  asset.approvedAt = null;
  asset.approvedBy = null;
  asset.content = aiResult.content;
  asset.provider = aiResult.provider;
  asset.markModified('content');
  await asset.save();

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'ASSET_REGENERATED',
    decision: 'NONE',
    details: {
      assetId: asset._id.toString(),
      assetType: asset.assetType,
      channel: asset.channel,
      version: asset.version,
      provider: aiResult.provider,
      fallbackUsed: Boolean(aiResult.fallbackUsed),
    },
  });

  return {
    provider: aiResult.provider,
    fallbackUsed: Boolean(aiResult.fallbackUsed),
    asset: serializeAsset(asset),
  };
}

/**
 * Validates all mandatory rules on the server and approves a draft asset.
 */
export async function approveCampaignAsset(campaignId, assetId, userId) {
  const { campaign, asset } = await findOwnedAssetOrThrow(campaignId, assetId, userId);
  assertCampaignApproved(campaign);

  if (asset.status === ASSET_STATUSES.APPROVED) {
    throw new AppError('Asset has already been approved.', 409);
  }

  const validationErrors = validateAssetForApproval(
    asset.assetType,
    asset.channel,
    asset.content
  );

  if (validationErrors.length > 0) {
    throw new AppError(validationErrors[0], 400, validationErrors);
  }

  asset.status = ASSET_STATUSES.APPROVED;
  asset.approvedAt = new Date();
  asset.approvedBy = userId;
  await asset.save();

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'ASSET_APPROVED',
    decision: 'APPROVED',
    details: {
      assetId: asset._id.toString(),
      assetType: asset.assetType,
      channel: asset.channel,
      version: asset.version,
    },
  });

  return serializeAsset(asset);
}
