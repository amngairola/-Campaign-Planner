import {
  createCampaign,
  deleteUserCampaign,
  getUserCampaignById,
  listLaunchedCampaigns,
  listUserCampaigns,
  updateUserCampaign,
} from '../services/campaignService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  validateCreateCampaignInput,
  validateUpdateCampaignInput,
} from '../validators/campaignValidator.js';

export const create = asyncHandler(async (req, res) => {
  const validatedInput = validateCreateCampaignInput(req.body);
  const campaign = await createCampaign(validatedInput, req.user.id);

  res.status(201).json({
    success: true,
    message: 'Campaign brief created successfully.',
    data: campaign,
  });
});

export const list = asyncHandler(async (req, res) => {
  const campaigns = await listUserCampaigns(req.user.id);

  res.status(200).json({
    success: true,
    count: campaigns.length,
    data: campaigns,
  });
});

export const listLaunched = asyncHandler(async (req, res) => {
  const campaigns = await listLaunchedCampaigns(req.user.id);

  res.status(200).json({
    success: true,
    count: campaigns.length,
    data: campaigns,
  });
});

export const getById = asyncHandler(async (req, res) => {
  const campaign = await getUserCampaignById(req.params.id, req.user.id);

  res.status(200).json({
    success: true,
    data: campaign,
  });
});

export const update = asyncHandler(async (req, res) => {
  const validatedInput = validateUpdateCampaignInput(req.body);
  const campaign = await updateUserCampaign(req.params.id, validatedInput, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Campaign brief updated successfully.',
    data: campaign,
  });
});

export const remove = asyncHandler(async (req, res) => {
  await deleteUserCampaign(req.params.id, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Campaign deleted successfully.',
  });
});
