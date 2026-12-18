import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveCampaignWorkflowProgress } from '../src/features/workflow/utils/workflowProgress.js';

function getNode(progress, id) {
  return progress.nodes.find((node) => node.id === id);
}

test('shows Start completed and Create Campaign active when no campaign is selected', () => {
  const progress = deriveCampaignWorkflowProgress({});

  assert.equal(progress.hasCampaign, false);
  assert.equal(getNode(progress, 'start').state, 'completed');
  assert.equal(getNode(progress, 'create_campaign').state, 'active');
  assert.equal(getNode(progress, 'ai_recommendations').state, 'pending');
  assert.equal(getNode(progress, 'plan_approval').state, 'pending');
  assert.equal(getNode(progress, 'launch_campaign').state, 'pending');
});

test('marks Create Campaign completed and AI Channel Recommendations active for a newly created campaign', () => {
  const progress = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'DRAFT', paidBudget: 170000 },
    recommendations: [],
  });

  assert.equal(progress.hasCampaign, true);
  assert.equal(getNode(progress, 'create_campaign').state, 'completed');
  assert.equal(getNode(progress, 'ai_recommendations').state, 'active');
  assert.equal(getNode(progress, 'select_channels').state, 'pending');
});

test('tracks generated recommendations and channel selection state accurately', () => {
  const progress = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'DRAFT', paidBudget: 170000 },
    recommendations: [
      { id: 'r1', channel: 'META', selected: true, budget: 80000 },
      { id: 'r2', channel: 'GOOGLE_SEARCH', selected: true, budget: 60000 },
      { id: 'r3', channel: 'ORGANIC', selected: false, budget: 0 },
    ],
  });

  assert.equal(getNode(progress, 'ai_recommendations').state, 'completed');
  assert.equal(getNode(progress, 'select_channels').state, 'completed');
  assert.equal(getNode(progress, 'plan_approval').state, 'active');
  assert.equal(getNode(progress, 'plan_approval').badgeText, 'Ready to submit');
});

test('keeps Select Channels active when no channels are selected or budget exceeds cap', () => {
  const noneSelected = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'DRAFT', paidBudget: 170000 },
    recommendations: [{ id: 'r1', channel: 'META', selected: false, budget: 80000 }],
  });
  assert.equal(getNode(noneSelected, 'select_channels').state, 'active');
  assert.equal(getNode(noneSelected, 'plan_approval').state, 'pending');

  const overBudget = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'DRAFT', paidBudget: 50000 },
    recommendations: [{ id: 'r1', channel: 'META', selected: true, budget: 80000 }],
    exceedsBudgetCap: true,
  });
  assert.equal(getNode(overBudget, 'select_channels').state, 'active');
  assert.equal(getNode(overBudget, 'select_channels').badgeText, 'Over budget');
});

test('marks Human Approval 1 as awaiting_approval when LangGraph pauses at interrupt', () => {
  const progress = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'PLANNING', paidBudget: 170000 },
    recommendations: [{ id: 'r1', channel: 'META', selected: true, budget: 80000 }],
    workflowStatus: 'PENDING_APPROVAL',
    approvalDecision: 'PENDING',
  });

  assert.equal(getNode(progress, 'select_channels').state, 'completed');
  const planNode = getNode(progress, 'plan_approval');
  assert.equal(planNode.state, 'awaiting_approval');
  assert.equal(planNode.badgeText, 'Awaiting Approval');
  assert.equal(getNode(progress, 'generate_assets').state, 'pending');
});

test('highlights rejected Plan Approval and activates Revise Plan branch with reason', () => {
  const progress = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'DRAFT', paidBudget: 170000 },
    recommendations: [{ id: 'r1', channel: 'META', selected: true, budget: 80000 }],
    workflowStatus: 'REJECTED',
    approvalDecision: 'REJECTED',
    rejectionReason: 'Shift ₹20,000 toward Google Search.',
  });

  const planNode = getNode(progress, 'plan_approval');
  assert.equal(planNode.state, 'rejected');
  assert.equal(planNode.branch.active, true);
  assert.match(planNode.description, /Shift ₹20,000/);
  assert.equal(getNode(progress, 'select_channels').state, 'active');
  assert.equal(progress.isPlanRejected, true);
});

test('marks Plan Approval completed and Generate Marketing Assets active once plan is approved', () => {
  const progress = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'APPROVED', paidBudget: 170000 },
    recommendations: [{ id: 'r1', channel: 'META', selected: true, budget: 80000, approved: true }],
    workflowStatus: 'COMPLETED',
    approvalDecision: 'APPROVED',
    assets: [],
  });

  assert.equal(getNode(progress, 'plan_approval').state, 'completed');
  assert.equal(getNode(progress, 'generate_assets').state, 'active');
  assert.equal(getNode(progress, 'asset_approval').state, 'pending');
});

test('shows partial asset approval progress (3 of 5 approved) and blocks launch', () => {
  const progress = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'APPROVED', paidBudget: 170000 },
    recommendations: [
      { id: 'r1', channel: 'META', selected: true, budget: 50000, approved: true },
      { id: 'r2', channel: 'LINKEDIN', selected: true, budget: 50000, approved: true },
      { id: 'r3', channel: 'GOOGLE_SEARCH', selected: true, budget: 50000, approved: true },
    ],
    workflowStatus: 'COMPLETED',
    approvalDecision: 'APPROVED',
    assets: [
      { id: 'a1', assetType: 'AD_COPY', channel: 'META', status: 'APPROVED' },
      { id: 'a2', assetType: 'AD_COPY', channel: 'LINKEDIN', status: 'APPROVED' },
      { id: 'a3', assetType: 'AD_COPY', channel: 'GOOGLE_SEARCH', status: 'DRAFT' },
      { id: 'a4', assetType: 'LANDING_PAGE', status: 'APPROVED' },
      { id: 'a5', assetType: 'REGISTRATION_FORM', status: 'DRAFT' },
    ],
    readiness: {
      ready: false,
      alreadyLaunched: false,
      requiredCount: 5,
      approvedCount: 3,
      pendingCount: 2,
      missingCount: 0,
      outdatedAssets: [],
      blockers: [
        'Ad Copy (GOOGLE_SEARCH) is still in DRAFT status and must be approved.',
        'Registration Form is still in DRAFT status and must be approved.',
      ],
    },
  });

  const assetApproval = getNode(progress, 'asset_approval');
  assert.equal(assetApproval.state, 'awaiting_approval');
  assert.equal(assetApproval.badgeText, '3 of 5 approved');
  assert.equal(assetApproval.progressValue, 60);

  const launchNode = getNode(progress, 'launch_campaign');
  assert.equal(launchNode.state, 'pending');
  assert.equal(launchNode.badgeText, 'Blocked (2)');
  assert.equal(launchNode.blockerCount, 2);
});

test('activates Launch Campaign when all required assets are approved and readiness passes', () => {
  const progress = deriveCampaignWorkflowProgress({
    campaign: { id: 'camp-1', title: 'Fall Open House', program: 'MBA', status: 'APPROVED', paidBudget: 170000 },
    recommendations: [{ id: 'r1', channel: 'META', selected: true, budget: 50000, approved: true }],
    workflowStatus: 'COMPLETED',
    approvalDecision: 'APPROVED',
    assets: [
      { id: 'a1', assetType: 'AD_COPY', channel: 'META', status: 'APPROVED' },
      { id: 'a2', assetType: 'LANDING_PAGE', status: 'APPROVED' },
      { id: 'a3', assetType: 'REGISTRATION_FORM', status: 'APPROVED' },
    ],
    readiness: {
      ready: true,
      alreadyLaunched: false,
      requiredCount: 3,
      approvedCount: 3,
      pendingCount: 0,
      missingCount: 0,
      outdatedAssets: [],
      blockers: [],
    },
  });

  assert.equal(getNode(progress, 'asset_approval').state, 'completed');
  assert.equal(getNode(progress, 'asset_approval').badgeText, '3 of 3 approved');
  assert.equal(getNode(progress, 'launch_campaign').state, 'active');
  assert.equal(getNode(progress, 'launch_campaign').badgeText, 'Ready');
  assert.equal(getNode(progress, 'end').state, 'pending');
});

test('marks Launch Campaign and End completed when campaign is launched', () => {
  const progress = deriveCampaignWorkflowProgress({
    campaign: {
      id: 'camp-1',
      title: 'Fall Open House',
      program: 'MBA',
      status: 'LAUNCHED',
      launchStatus: 'LAUNCHED',
      launchReference: 'CU-EDMO360-20261218-AB12CD34',
      paidBudget: 170000,
    },
    recommendations: [{ id: 'r1', channel: 'META', selected: true, budget: 50000, approved: true }],
    workflowStatus: 'COMPLETED',
    approvalDecision: 'APPROVED',
    assets: [
      { id: 'a1', assetType: 'AD_COPY', channel: 'META', status: 'APPROVED' },
      { id: 'a2', assetType: 'LANDING_PAGE', status: 'APPROVED' },
      { id: 'a3', assetType: 'REGISTRATION_FORM', status: 'APPROVED' },
    ],
    readiness: {
      ready: false,
      alreadyLaunched: true,
      requiredCount: 3,
      approvedCount: 3,
      pendingCount: 0,
      missingCount: 0,
      outdatedAssets: [],
      blockers: [],
      launchReference: 'CU-EDMO360-20261218-AB12CD34',
    },
  });

  assert.equal(progress.isLaunched, true);
  assert.equal(progress.percentComplete, 100);
  assert.equal(getNode(progress, 'launch_campaign').state, 'completed');
  assert.equal(getNode(progress, 'end').state, 'completed');
});
