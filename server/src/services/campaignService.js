import mongoose from 'mongoose';
import { ASSET_STATUSES } from '../ai/assets/assetSchemas.js';
import { mongooseCheckpointer } from '../ai/graph/checkpointer.js';
import Campaign from '../models/Campaign.js';
import CampaignAsset from '../models/CampaignAsset.js';
import CampaignMemory from '../models/CampaignMemory.js';
import Recommendation from '../models/Recommendation.js';
import WorkflowRun from '../models/WorkflowRun.js';
import { CAMPAIGN_STATUSES } from '../utils/campaignConstants.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from './auditService.js';

function assertValidObjectId(campaignId) {
  if (!mongoose.isValidObjectId(campaignId)) {
    throw new AppError('Invalid campaign identifier.', 400);
  }
}

/**
 * Formats a Campaign document into a consistent API representation.
 */
export function serializeCampaign(campaign) {
  return {
    id: campaign._id.toString(),
    title: campaign.title,
    eventType: campaign.eventType,
    program: campaign.program,
    eventDate: campaign.eventDate,
    eventTime: campaign.eventTime,
    audience: campaign.audience,
    registrationGoal: campaign.registrationGoal,
    paidBudget: campaign.paidBudget,
    createdBy: campaign.createdBy.toString(),
    status: campaign.status,
    launchStatus: campaign.launchStatus || 'NOT_LAUNCHED',
    launchedAt: campaign.launchedAt || null,
    launchedBy: campaign.launchedBy ? campaign.launchedBy.toString() : null,
    launchReference: campaign.launchReference || null,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
  };
}

/**
 * Finds a campaign by ID and verifies it belongs to the requesting Marketing User.
 */
export async function findOwnedCampaignOrThrow(campaignId, userId) {
  assertValidObjectId(campaignId);

  const campaign = await Campaign.findById(campaignId);
  if (!campaign) {
    throw new AppError('Campaign not found.', 404);
  }

  if (campaign.createdBy.toString() !== userId) {
    throw new AppError('Access denied. You do not have permission to access this campaign.', 403);
  }

  return campaign;
}

export async function createCampaign(payload, userId) {
  const campaign = await Campaign.create({
    ...payload,
    createdBy: userId,
    status: CAMPAIGN_STATUSES.DRAFT,
    launchStatus: 'NOT_LAUNCHED',
  });

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'CAMPAIGN_CREATED',
    decision: 'NONE',
    details: {
      title: campaign.title,
      program: campaign.program,
      eventType: campaign.eventType,
      paidBudget: campaign.paidBudget,
    },
  });

  return serializeCampaign(campaign);
}

export async function listUserCampaigns(userId) {
  const campaigns = await Campaign.find({ createdBy: userId }).sort({ createdAt: -1 });
  return campaigns.map(serializeCampaign);
}

export async function listLaunchedCampaigns(userId) {
  const campaigns = await Campaign.find({
    createdBy: userId,
    launchStatus: 'LAUNCHED',
  }).sort({ launchedAt: -1, createdAt: -1 });

  return campaigns.map(serializeCampaign);
}

export async function getUserCampaignById(campaignId, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);
  return serializeCampaign(campaign);
}

export async function updateUserCampaign(campaignId, payload, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED || campaign.launchStatus === 'LAUNCHED') {
    throw new AppError('Launched campaigns cannot be edited.', 409);
  }

  const wasApproved = campaign.status === CAMPAIGN_STATUSES.APPROVED;

  Object.assign(campaign, payload);

  // Brief edits after plan approval invalidate prior plan/asset approvals so stale approvals cannot launch.
  if (wasApproved) {
    campaign.status = CAMPAIGN_STATUSES.DRAFT;
    await Promise.all([
      Recommendation.updateMany({ campaignId: campaign._id }, { $set: { approved: false } }),
      CampaignAsset.updateMany(
        { campaignId: campaign._id },
        { $set: { status: ASSET_STATUSES.DRAFT, approvedAt: null, approvedBy: null } }
      ),
    ]);
  }

  await campaign.save();

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'CAMPAIGN_UPDATED',
    decision: 'NONE',
    details: {
      updatedFields: Object.keys(payload),
      invalidatedPriorApproval: wasApproved,
    },
  });

  return serializeCampaign(campaign);
}

export async function deleteUserCampaign(campaignId, userId) {
  const campaign = await findOwnedCampaignOrThrow(campaignId, userId);

  if (campaign.status === CAMPAIGN_STATUSES.LAUNCHED || campaign.launchStatus === 'LAUNCHED') {
    throw new AppError('Launched campaigns cannot be deleted.', 409);
  }

  const runs = await WorkflowRun.find({ campaignId: campaign._id }).select('threadId');
  await Promise.all([
    Recommendation.deleteMany({ campaignId: campaign._id }),
    WorkflowRun.deleteMany({ campaignId: campaign._id }),
    CampaignMemory.deleteMany({ campaignId: campaign._id }),
    CampaignAsset.deleteMany({ campaignId: campaign._id }),
    ...runs.map((run) => mongooseCheckpointer.deleteThread(run.threadId)),
  ]);
  await campaign.deleteOne();

  await recordAuditLog({
    userId,
    campaignId: campaign._id,
    action: 'CAMPAIGN_DELETED',
    decision: 'NONE',
    details: {
      title: campaign.title,
    },
  });
}
