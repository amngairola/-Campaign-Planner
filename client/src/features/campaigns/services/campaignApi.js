import { apiClient } from '../../../lib/apiClient';

export async function fetchCampaigns() {
  const { data } = await apiClient.get('/campaigns');
  return data.data;
}

export async function fetchCampaignById(id) {
  const { data } = await apiClient.get(`/campaigns/${id}`);
  return data.data;
}

export async function createCampaign(payload) {
  const { data } = await apiClient.post('/campaigns', payload);
  return data.data;
}

export async function updateCampaign(id, payload) {
  const { data } = await apiClient.patch(`/campaigns/${id}`, payload);
  return data.data;
}

export async function deleteCampaign(id) {
  const { data } = await apiClient.delete(`/campaigns/${id}`);
  return data;
}
