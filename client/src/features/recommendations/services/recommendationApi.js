import { apiClient } from '../../../lib/apiClient';

export async function fetchCampaignRecommendations(campaignId) {
  const { data } = await apiClient.get(`/campaigns/${campaignId}/recommendations`);
  return data;
}

export async function generateCampaignRecommendations(campaignId, options = {}) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/recommendations/generate`, options);
  return data;
}

export async function updateCampaignRecommendation(campaignId, recommendationId, payload) {
  const { data } = await apiClient.patch(
    `/campaigns/${campaignId}/recommendations/${recommendationId}`,
    payload
  );
  return data;
}
