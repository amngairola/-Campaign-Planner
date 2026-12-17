import { apiClient } from '../../../lib/apiClient';

export async function runCampaignWorkflow(campaignId, options = {}) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/workflow/run`, options);
  return data;
}

export async function fetchWorkflowStatus(campaignId) {
  const { data } = await apiClient.get(`/campaigns/${campaignId}/workflow/status`);
  return data;
}

export async function approveCampaignWorkflow(campaignId) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/workflow/approve`);
  return data;
}

export async function rejectCampaignWorkflow(campaignId, reason) {
  const { data } = await apiClient.post(`/campaigns/${campaignId}/workflow/reject`, { reason });
  return data;
}
