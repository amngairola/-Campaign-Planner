import { apiClient } from '../../../lib/apiClient';

export async function fetchCampaignMemories(campaignId, params = {}) {
  const { data } = await apiClient.get(`/campaigns/${campaignId}/memories`, { params });
  return data;
}

export async function createCampaignMemory(campaignId, payload) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/memories`, payload);
  return data;
}
