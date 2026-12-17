import mongoose from 'mongoose';
import Campaign from '../models/Campaign.js';
import CampaignMemory from '../models/CampaignMemory.js';
import { AppError } from '../utils/errors.js';
import { MEMORY_TYPES, VALID_MEMORY_TYPES } from '../utils/memoryConstants.js';

function validateMemoryPayload({ memoryType, content, metadata = {} } = {}) {
  const normalizedType = typeof memoryType === 'string' ? memoryType.trim().toUpperCase() : '';
  if (!VALID_MEMORY_TYPES.includes(normalizedType)) {
    throw new AppError(
      `Invalid memoryType. Must be one of: ${VALID_MEMORY_TYPES.join(', ')}.`,
      400
    );
  }

  const normalizedContent = typeof content === 'string' ? content.trim() : '';
  if (normalizedContent.length < 3 || normalizedContent.length > 2000) {
    throw new AppError('Memory content must be between 3 and 2000 characters.', 400);
  }

  const safeMetadata =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};

  return {
    memoryType: normalizedType,
    content: normalizedContent,
    metadata: safeMetadata,
  };
}

function normalizeMemoryTypeFilter(memoryType) {
  if (!memoryType) return undefined;
  const normalizedType = memoryType.toString().trim().toUpperCase();
  if (!VALID_MEMORY_TYPES.includes(normalizedType)) {
    throw new AppError(
      `Invalid memoryType. Must be one of: ${VALID_MEMORY_TYPES.join(', ')}.`,
      400
    );
  }
  return normalizedType;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertValidUserId(userId) {
  if (!userId || !mongoose.isValidObjectId(userId)) {
    throw new AppError('Valid userId is required for memory operations.', 400);
  }
}

/**
 * Validates and saves a long-term memory entry owned by userId.
 */
export async function saveMemory({
  userId,
  campaignId = null,
  memoryType,
  content,
  metadata = {},
}) {
  assertValidUserId(userId);

  const {
    memoryType: normalizedType,
    content: normalizedContent,
    metadata: safeMetadata,
  } = validateMemoryPayload({ memoryType, content, metadata });

  let resolvedCampaignId = null;
  if (campaignId !== null && campaignId !== undefined && campaignId !== '') {
    if (!mongoose.isValidObjectId(campaignId)) {
      throw new AppError('Invalid campaign identifier.', 400);
    }
    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      throw new AppError('Campaign not found.', 404);
    }
    if (campaign.createdBy.toString() !== userId.toString()) {
      throw new AppError('Access denied. You do not own this campaign.', 403);
    }
    resolvedCampaignId = campaign._id;
  }

  const doc = await CampaignMemory.create({
    userId,
    campaignId: resolvedCampaignId,
    memoryType: normalizedType,
    content: normalizedContent,
    metadata: safeMetadata,
  });

  return doc.toJSON();
}

/**
 * Searches long-term memories scoped strictly to userId using MongoDB queries and indexes.
 */
export async function searchMemories({
  userId,
  campaignId,
  memoryType,
  query,
  includeGlobal = false,
  limit = 25,
} = {}) {
  assertValidUserId(userId);

  const filter = { userId };

  if (campaignId) {
    if (!mongoose.isValidObjectId(campaignId)) {
      throw new AppError('Invalid campaign identifier.', 400);
    }
    filter.$or = includeGlobal
      ? [{ campaignId }, { campaignId: null }]
      : [{ campaignId }];
  }

  const normalizedType = normalizeMemoryTypeFilter(memoryType);
  if (normalizedType) {
    filter.memoryType = normalizedType;
  }

  if (typeof query === 'string' && query.trim().length > 0) {
    filter.content = { $regex: escapeRegex(query.trim()), $options: 'i' };
  }

  const safeLimit = Math.min(Math.max(1, Number(limit) || 25), 100);
  const docs = await CampaignMemory.find(filter).sort({ createdAt: -1 }).limit(safeLimit);

  return docs.map((doc) => doc.toJSON());
}

/**
 * Retrieves CAMPAIGN_CONTEXT memories for a specific owned campaign.
 */
export async function getCampaignContext(userId, campaignId, limit = 10) {
  assertValidUserId(userId);
  if (!campaignId || !mongoose.isValidObjectId(campaignId)) {
    return [];
  }

  const docs = await CampaignMemory.find({
    userId,
    campaignId,
    memoryType: MEMORY_TYPES.CAMPAIGN_CONTEXT,
  })
    .sort({ createdAt: -1 })
    .limit(limit);

  return docs.map((doc) => doc.toJSON());
}

/**
 * Retrieves USER_PREFERENCE memories owned by userId.
 */
export async function getUserPreferences(userId, limit = 10) {
  assertValidUserId(userId);

  const docs = await CampaignMemory.find({
    userId,
    memoryType: MEMORY_TYPES.USER_PREFERENCE,
  })
    .sort({ createdAt: -1 })
    .limit(limit);

  return docs.map((doc) => doc.toJSON());
}

/**
 * Retrieves relevant PAST_DECISION memories owned by userId, prioritizing
 * matching campaignId, program, or eventType metadata.
 */
export async function getRelevantPastDecisions(
  userId,
  { campaignId, program, eventType, limit = 10 } = {}
) {
  assertValidUserId(userId);

  const docs = await CampaignMemory.find({
    userId,
    memoryType: MEMORY_TYPES.PAST_DECISION,
  })
    .sort({ createdAt: -1 })
    .limit(Math.max(limit * 3, 20));

  const items = docs.map((doc) => doc.toJSON());
  if (!campaignId && !program && !eventType) {
    return items.slice(0, limit);
  }

  const scored = items.map((item) => {
    let score = 0;
    if (campaignId && item.campaignId === campaignId.toString()) score += 3;
    if (program && item.metadata?.program === program) score += 2;
    if (eventType && item.metadata?.eventType === eventType) score += 1;
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}

/**
 * Aggregates campaign context, user preferences, past decisions, and performance insights
 * for advisory injection into the LangGraph recommendation workflow.
 */
export async function loadRelevantMemoriesForWorkflow({ userId, campaignBrief }) {
  if (!userId || !mongoose.isValidObjectId(userId)) {
    return {
      campaignContext: [],
      userPreferences: [],
      pastDecisions: [],
      performanceInsights: [],
    };
  }

  const campaignId = campaignBrief?.id || null;

  const [campaignContext, userPreferences, pastDecisions, performanceInsights] = await Promise.all([
    campaignId ? getCampaignContext(userId, campaignId, 5) : Promise.resolve([]),
    getUserPreferences(userId, 5),
    getRelevantPastDecisions(userId, {
      campaignId,
      program: campaignBrief?.program,
      eventType: campaignBrief?.eventType,
      limit: 5,
    }),
    searchMemories({
      userId,
      campaignId,
      memoryType: MEMORY_TYPES.PERFORMANCE_INSIGHT,
      includeGlobal: true,
      limit: 5,
    }),
  ]);

  return {
    campaignContext,
    userPreferences,
    pastDecisions,
    performanceInsights,
  };
}
