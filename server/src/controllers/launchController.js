import { getCampaignAuditLogs } from '../services/auditService.js';
import { findOwnedCampaignOrThrow } from '../services/campaignService.js';
import { getCampaignLaunchReadiness, launchCampaign } from '../services/launchService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getLaunchReadiness = asyncHandler(async (req, res) => {
  const readiness = await getCampaignLaunchReadiness(req.params.id, req.user.id);
  res.status(200).json({
    success: true,
    data: readiness,
  });
});

export const launch = asyncHandler(async (req, res) => {
  const result = await launchCampaign(req.params.id, req.user.id);
  res.status(200).json({
    success: true,
    alreadyLaunched: result.alreadyLaunched,
    message: result.alreadyLaunched
      ? 'Campaign is already launched.'
      : 'Simulated campaign launch completed successfully.',
    data: result.campaign,
    readiness: result.readiness,
  });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const campaign = await findOwnedCampaignOrThrow(req.params.id, req.user.id);
  const logs = await getCampaignAuditLogs(campaign._id, 50);

  res.status(200).json({
    success: true,
    count: logs.length,
    data: logs,
  });
});
