import { apiClient } from '../../../lib/apiClient';

export async function fetchLaunchReadiness(campaignId) {
  const { data } = await apiClient.get(`/campaigns/${campaignId}/launch/readiness`);
  return data;
}

export async function launchCampaign(campaignId) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/launch`);
  return data;
}

export async function fetchLaunchedCampaigns() {
  const { data } = await apiClient.get('/campaigns/launched');
  return data.data;
}
