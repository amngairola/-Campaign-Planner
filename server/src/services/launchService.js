import crypto from 'node:crypto';
import {
  ASSET_STATUSES,
  ASSET_TYPES,
  validateAssetForApproval,
} from '../ai/assets/assetSchemas.js';
import Campaign from '../models/Campaign.js';
import CampaignAsset from '../models/CampaignAsset.js';
import Recommendation from '../models/Recommendation.js';
import WorkflowRun from '../models/WorkflowRun.js';
import { CAMPAIGN_STATUSES } from '../utils/campaignConstants.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';
import { findOwnedCampaignOrThrow, serializeCampaign } from './campaignService.js';

function formatAssetLabel(assetType, channel) {
  if (assetType === ASSET_TYPES.AD_COPY) return `Ad Copy (${channel})`;
  if (assetType === ASSET_TYPES.LANDING_PAGE) return 'Landing Page';
  if (assetType === ASSET_TYPES.REGISTRATION_FORM) return 'Registration Form';
  return assetType;
}

function generateLaunchReference() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `CU-EDMO360-${datePart}-${randomPart}`;
}

/**
 * Evaluates backend launch readiness for an owned campaign, verifying plan approval,
 * required assets, valid content, and non-outdated approval timestamps.
 */
export async function evaluateLaunchReadiness(campaign) {
  const alreadyLaunched =
    campaign.launchStatus === 'LAUNCHED' || campaign.status === CAMPAIGN_STATUSES.LAUNCHED;

  const [selectedRecommendations, assets, latestApprovedRun] = await Promise.all([
    Recommendation.find({ campaignId: campaign._id, selected: true }).sort({ createdAt: 1 }),
    CampaignAsset.find({ campaignId: campaign._id }),
    WorkflowRun.findOne({
      campaignId: campaign._id,
      approvalDecision: 'APPROVED',
      workflowStatus: 'COMPLETED',
    }).sort({ approvedAt: -1, createdAt: -1 }),
  ]);

  const blockers = [];
  const missingAssets = [];
  const pendingAssets = [];
  const outdatedAssets = [];
  let statusCode = 400;

  if (!alreadyLaunched && campaign.status !== CAMPAIGN_STATUSES.APPROVED) {
    blockers.push('Campaign plan must be APPROVED before launching.');
    statusCode = 409;
  }

  if (!alreadyLaunched && campaign.status === CAMPAIGN_STATUSES.APPROVED && !latestApprovedRun) {
    blockers.push('Approved HITL workflow record is missing for this campaign.');
    statusCode = 409;
  }

  if (selectedRecommendations.length === 0) {
    blockers.push('At least one selected recommendation channel is required.');
  }

  const requiredSlots = [
    ...selectedRecommendations.map((rec) => ({
      assetType: ASSET_TYPES.AD_COPY,
      channel: rec.channel,
      label: formatAssetLabel(ASSET_TYPES.AD_COPY, rec.channel),
    })),
    {
      assetType: ASSET_TYPES.LANDING_PAGE,
      channel: null,
      label: formatAssetLabel(ASSET_TYPES.LANDING_PAGE, null),
    },
    {
      assetType: ASSET_TYPES.REGISTRATION_FORM,
      channel: null,
      label: formatAssetLabel(ASSET_TYPES.REGISTRATION_FORM, null),
    },
  ];

  let approvedCount = 0;

  for (const slot of requiredSlots) {
    const match = assets.find(
      (asset) =>
        asset.assetType === slot.assetType && (asset.channel || null) === (slot.channel || null)
    );

    if (!match) {
      missingAssets.push(slot.label);
      blockers.push(`Missing required asset: ${slot.label}.`);
      continue;
    }

    if (match.status !== ASSET_STATUSES.APPROVED) {
      pendingAssets.push(slot.label);
      blockers.push(`${slot.label} is still in DRAFT status and must be approved.`);
      continue;
    }

    const contentErrors = validateAssetForApproval(match.assetType, match.channel, match.content);
    if (contentErrors.length > 0) {
      blockers.push(`${slot.label} failed validation: ${contentErrors[0]}`);
      continue;
    }

    const approvedAtMs = match.approvedAt ? new Date(match.approvedAt).getTime() : 0;
    const planApprovedAtMs = latestApprovedRun?.approvedAt
      ? new Date(latestApprovedRun.approvedAt).getTime()
      : 0;
    const updatedAtMs = match.updatedAt ? new Date(match.updatedAt).getTime() : 0;

    if (
      !approvedAtMs ||
      (planApprovedAtMs && approvedAtMs < planApprovedAtMs) ||
      updatedAtMs > approvedAtMs + 1000
    ) {
      outdatedAssets.push(slot.label);
      blockers.push(`${slot.label} approval is outdated and must be re-approved.`);
      statusCode = 409;
      continue;
    }

    approvedCount += 1;
  }

  // Also ensure no selected recommendation has outdated approval
  if (
    !alreadyLaunched &&
    campaign.status === CAMPAIGN_STATUSES.APPROVED &&
    selectedRecommendations.some((rec) => !rec.approved)
  ) {
    blockers.push('Selected channel recommendations contain unapproved changes.');
    statusCode = 409;
  }

  return {
    ready: !alreadyLaunched && blockers.length === 0,
    alreadyLaunched,
    failureStatusCode: statusCode,
    campaignStatus: campaign.status,
    launchStatus: campaign.launchStatus || 'NOT_LAUNCHED',
    launchedAt: campaign.launchedAt || null,
    launchReference: campaign.launchReference || null,
    requiredCount: requiredSlots.length,
    approvedCount,
    pendingCount: pendingAssets.length,
    missingCount: missingAssets.length,
    missingAssets,
    pendingAssets,
    outdatedAssets,
    blockers,
  };
}

export async function getCampaignLaunchReadiness(campaignId, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);
  return evaluateLaunchReadiness(campaign);
}

/**
 * Executes an idempotent simulated campaign launch after verifying all backend gates.
 */
export async function launchCampaign(campaignId, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  if (campaign.launchStatus === 'LAUNCHED' || campaign.status === CAMPAIGN_STATUSES.LAUNCHED) {
    const readiness = await evaluateLaunchReadiness(campaign);
    return {
      alreadyLaunched: true,
      campaign: serializeCampaign(campaign),
      readiness,
    };
  }

  const readiness = await evaluateLaunchReadiness(campaign);
  if (!readiness.ready) {
    throw new AppError(
      readiness.blockers[0] || 'Campaign is not ready to launch.',
      readiness.failureStatusCode || 400,
      readiness.blockers
    );
  }

  const launchedAt = new Date();
  const launchReference = generateLaunchReference();

  const updated = await Campaign.findOneAndUpdate(
    {
      _id: campaign._id,
      createdBy: userId,
      status: CAMPAIGN_STATUSES.APPROVED,
      launchStatus: 'NOT_LAUNCHED',
    },
    {
      $set: {
        status: CAMPAIGN_STATUSES.LAUNCHED,
        launchStatus: 'LAUNCHED',
        launchedAt,
        launchedBy: userId,
        launchReference,
      },
    },
    { new: true }
  );

  // Handle rare concurrent launch race idempotently
  if (!updated) {
    const latest = await findOwnedCampaignOrThrow(campaignId, userId);
    if (latest.launchStatus === 'LAUNCHED' || latest.status === CAMPAIGN_STATUSES.LAUNCHED) {
      const latestReadiness = await evaluateLaunchReadiness(latest);
      return {
        alreadyLaunched: true,
        campaign: serializeCampaign(latest),
        readiness: latestReadiness,
      };
    }
    throw new AppError('Campaign launch state changed concurrently. Please retry.', 409);
  }

  const selectedChannels = (
    await Recommendation.find({ campaignId: campaign._id, selected: true }).select('channel')
  ).map((r) => r.channel);

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'CAMPAIGN_LAUNCHED',
    decision: 'APPROVED',
    details: {
      launchReference,
      launchedAt: launchedAt.toISOString(),
      approvedAssetCount: readiness.approvedCount,
      channels: selectedChannels,
      simulated: true,
    },
  });

  const postLaunchReadiness = await evaluateLaunchReadiness(updated);

  return {
    alreadyLaunched: false,
    campaign: serializeCampaign(updated),
    readiness: postLaunchReadiness,
  };
}
