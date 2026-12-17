import { recordAuditLog } from '../services/auditService.js';
import { findOwnedCampaignOrThrow } from '../services/campaignService.js';
import {
  getCampaignContext,
  getRelevantPastDecisions,
  getUserPreferences,
  saveMemory,
  searchMemories,
} from '../services/memoryService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { MEMORY_TYPES } from '../utils/memoryConstants.js';

export const createMemory = asyncHandler(async (req, res) => {
  const campaign = await findOwnedCampaignOrThrow(req.params.id, req.user.id);
  const { memoryType, content, metadata, scope } = req.body || {};

  const attachCampaign = scope === 'user' ? null : campaign._id.toString();

  const memory = await saveMemory({
    userId: req.user.id,
    campaignId: attachCampaign,
    memoryType,
    content,
    metadata: {
      ...(metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {}),
      program: campaign.program,
      eventType: campaign.eventType,
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    campaignId: campaign._id,
    action: 'MEMORY_CREATED',
    decision: 'NONE',
    details: {
      memoryId: memory.id,
      memoryType: memory.memoryType,
      scope: attachCampaign ? 'campaign' : 'user',
    },
  });

  res.status(201).json({
    success: true,
    message: 'Campaign memory saved successfully.',
    data: memory,
  });
});

export const listMemories = asyncHandler(async (req, res) => {
  const campaign = await findOwnedCampaignOrThrow(req.params.id, req.user.id);
  const memoryType = req.query?.memoryType;
  const query = req.query?.q;

  const [allMemories, campaignContext, userPreferences, pastDecisions, performanceInsights] =
    await Promise.all([
      searchMemories({
        userId: req.user.id,
        campaignId: campaign._id.toString(),
        memoryType,
        query,
        includeGlobal: true,
        limit: 50,
      }),
      getCampaignContext(req.user.id, campaign._id.toString(), 20),
      getUserPreferences(req.user.id, 20),
      getRelevantPastDecisions(req.user.id, {
        campaignId: campaign._id.toString(),
        program: campaign.program,
        eventType: campaign.eventType,
        limit: 20,
      }),
      searchMemories({
        userId: req.user.id,
        campaignId: campaign._id.toString(),
        memoryType: MEMORY_TYPES.PERFORMANCE_INSIGHT,
        includeGlobal: true,
        limit: 20,
      }),
    ]);

  res.status(200).json({
    success: true,
    count: allMemories.length,
    data: allMemories,
    grouped: {
      campaignContext,
      userPreferences,
      pastDecisions,
      performanceInsights,
    },
  });
});
