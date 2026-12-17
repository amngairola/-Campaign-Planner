import {
  generateCampaignRecommendations,
  getCampaignRecommendations,
  updateCampaignRecommendation,
} from '../services/recommendationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const generate = asyncHandler(async (req, res) => {
  const regenerate =
    req.body?.regenerate === true || req.query?.regenerate === 'true';

  const result = await generateCampaignRecommendations(req.params.id, req.user.id, {
    regenerate,
  });

  res.status(201).json({
    success: true,
    message: 'Campaign recommendations generated successfully.',
    provider: result.provider,
    fallbackUsed: result.fallbackUsed,
    summary: result.summary,
    data: result.recommendations,
  });
});

export const list = asyncHandler(async (req, res) => {
  const result = await getCampaignRecommendations(req.params.id, req.user.id);

  res.status(200).json({
    success: true,
    summary: result.summary,
    data: result.recommendations,
  });
});

export const update = asyncHandler(async (req, res) => {
  const result = await updateCampaignRecommendation(
    req.params.id,
    req.params.recommendationId,
    req.body || {},
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Recommendation updated successfully.',
    summary: result.summary,
    data: result.recommendation,
  });
});
