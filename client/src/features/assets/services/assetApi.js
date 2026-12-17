import { apiClient } from '../../../lib/apiClient';

export async function fetchCampaignAssets(campaignId) {
  const { data } = await apiClient.get(`/campaigns/${campaignId}/assets`);
  return data;
}

export async function generateCampaignAssets(campaignId, options = {}) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/assets/generate`, options);
  return data;
}

export async function updateCampaignAsset(campaignId, assetId, content) {
  const { data } = await apiClient.patch(`/campaigns/${campaignId}/assets/${assetId}`, { content });
  return data;
}

export async function regenerateCampaignAsset(campaignId, assetId) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/assets/${assetId}/regenerate`);
  return data;
}

export async function approveCampaignAsset(campaignId, assetId) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/assets/${assetId}/approve`);
  return data;
}
