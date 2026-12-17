import {
  approveCampaignAsset,
  generateAssetsForCampaign,
  listAssetsForCampaign,
  regenerateCampaignAsset,
  updateCampaignAsset,
} from '../services/assetService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const generateAssets = asyncHandler(async (req, res) => {
  const regenerate =
    req.body?.regenerate === true || req.query?.regenerate === 'true';

  const result = await generateAssetsForCampaign(req.params.id, req.user.id, {
    regenerate,
  });

  res.status(201).json({
    success: true,
    message: 'Campaign assets generated successfully.',
    provider: result.provider,
    fallbackUsed: result.fallbackUsed,
    data: result.assets,
  });
});

export const listAssets = asyncHandler(async (req, res) => {
  const assets = await listAssetsForCampaign(req.params.id, req.user.id);

  res.status(200).json({
    success: true,
    count: assets.length,
    data: assets,
  });
});

export const editAsset = asyncHandler(async (req, res) => {
  const asset = await updateCampaignAsset(
    req.params.id,
    req.params.assetId,
    req.body || {},
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Asset draft updated successfully.',
    data: asset,
  });
});

export const regenerateAsset = asyncHandler(async (req, res) => {
  const result = await regenerateCampaignAsset(
    req.params.id,
    req.params.assetId,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Asset regenerated as a new draft version.',
    provider: result.provider,
    fallbackUsed: result.fallbackUsed,
    data: result.asset,
  });
});

export const approveAsset = asyncHandler(async (req, res) => {
  const asset = await approveCampaignAsset(
    req.params.id,
    req.params.assetId,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Asset approved successfully.',
    data: asset,
  });
});
