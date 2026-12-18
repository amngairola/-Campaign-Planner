/**
 * Derives live Campaign Workflow Progress tree nodes from real backend/app state.
 * Never invents progress; maps directly to Campaign, Recommendation, WorkflowRun,
 * CampaignAsset, and LaunchReadiness fields.
 */
export function deriveCampaignWorkflowProgress(snapshot = {}) {
  const {
    campaign = null,
    isCreatingCampaign = false,
    recommendations = [],
    runningWorkflow = false,
    hasUnsavedRecommendationEdits = false,
    exceedsBudgetCap = false,
    workflowStatus = null,
    approvalDecision = null,
    rejectionReason = null,
    validationErrors = [],
    assets = [],
    generatingAssets = false,
    readiness = null,
    launching = false,
  } = snapshot || {};

  const hasCampaign = Boolean(campaign && campaign.id);
  const isLaunched = Boolean(
    hasCampaign &&
      (campaign.status === 'LAUNCHED' ||
        campaign.launchStatus === 'LAUNCHED' ||
        readiness?.alreadyLaunched)
  );
  const isPlanApproved = Boolean(
    hasCampaign &&
      (isLaunched || campaign.status === 'APPROVED' || approvalDecision === 'APPROVED')
  );
  const isPlanPendingApproval = Boolean(
    hasCampaign && !isPlanApproved && workflowStatus === 'PENDING_APPROVAL'
  );
  const isPlanRejected = Boolean(
    hasCampaign &&
      !isPlanApproved &&
      !isPlanPendingApproval &&
      (workflowStatus === 'REJECTED' || approvalDecision === 'REJECTED')
  );

  const selectedRecommendations = recommendations.filter((item) => item.selected);
  const selectedCount = selectedRecommendations.length;
  const hasRecommendations = recommendations.length > 0;
  const hasValidationIssue =
    exceedsBudgetCap ||
    hasUnsavedRecommendationEdits ||
    workflowStatus === 'VALIDATION_FAILED' ||
    (Array.isArray(validationErrors) && validationErrors.length > 0);

  // 1. START
  const startNode = {
    id: 'start',
    label: 'Start',
    description: 'Campaign planning workspace ready.',
    state: 'completed',
    sectionId: hasCampaign ? 'section-campaign-brief' : null,
    route: hasCampaign ? null : '/campaigns/new',
  };

  // 2. CREATE CAMPAIGN
  const createNode = {
    id: 'create_campaign',
    label: 'Create Campaign',
    description: hasCampaign
      ? `Brief "${campaign.title}" created for ${campaign.program}.`
      : 'Define event details, target audience, registration goal, and INR budget.',
    state: hasCampaign ? 'completed' : 'active',
    badgeText: hasCampaign ? 'Done' : isCreatingCampaign ? 'Editing' : 'Start here',
    sectionId: hasCampaign ? 'section-campaign-brief' : null,
    route: hasCampaign ? null : '/campaigns/new',
  };

  // 3. AI GENERATES MARKETING CHANNEL RECOMMENDATIONS
  let aiRecState = 'pending';
  let aiRecBadge = null;
  let aiRecDesc = 'LangChain generates 4–6 marketing channel recommendations (or offline fallback).';

  if (hasCampaign) {
    if (runningWorkflow && !hasRecommendations) {
      aiRecState = 'active';
      aiRecBadge = 'Running';
      aiRecDesc = 'Running LangGraph workflow with memory context to generate recommendations.';
    } else if (hasRecommendations) {
      aiRecState = 'completed';
      aiRecBadge = `${recommendations.length} channels`;
      aiRecDesc = `${recommendations.length} channel recommendations generated from your campaign brief.`;
    } else {
      aiRecState = 'active';
      aiRecBadge = 'Next';
      aiRecDesc = 'Click Run Planning Workflow to generate channel recommendations.';
    }
  }

  const aiRecommendationsNode = {
    id: 'ai_recommendations',
    label: 'AI Channel Recommendations',
    description: aiRecDesc,
    state: aiRecState,
    badgeText: aiRecBadge,
    sectionId: hasCampaign ? 'section-recommendations' : null,
  };

  // 4. USER SELECTS CHANNELS
  let selectState = 'pending';
  let selectBadge = null;
  let selectDesc = 'Choose channels and adjust INR budgets within your campaign paid budget cap.';

  if (hasCampaign && hasRecommendations) {
    if (isPlanApproved || isPlanPendingApproval || isLaunched) {
      selectState = 'completed';
      selectBadge = `${selectedCount} selected`;
      selectDesc = `${selectedCount} channel(s) locked into the submitted plan.`;
    } else if (isPlanRejected) {
      selectState = 'active';
      selectBadge = 'Revise';
      selectDesc = 'Plan was returned for revision. Adjust selected channels or INR budgets, then resubmit.';
    } else if (selectedCount === 0) {
      selectState = 'active';
      selectBadge = 'Select 1+';
      selectDesc = 'Select at least one recommended channel to proceed to plan approval.';
    } else if (hasValidationIssue) {
      selectState = 'active';
      selectBadge = exceedsBudgetCap ? 'Over budget' : 'Save edits';
      selectDesc = exceedsBudgetCap
        ? 'Selected channel budgets exceed your campaign paid budget cap.'
        : hasUnsavedRecommendationEdits
          ? 'Save or discard local channel edits before submitting for approval.'
          : validationErrors[0] || 'Resolve workflow validation checks before submitting.';
    } else {
      selectState = 'completed';
      selectBadge = `${selectedCount} selected`;
      selectDesc = `${selectedCount} channel(s) saved within budget cap and ready for human review.`;
    }
  }

  const selectChannelsNode = {
    id: 'select_channels',
    label: 'Select Channels',
    description: selectDesc,
    state: selectState,
    badgeText: selectBadge,
    sectionId: hasCampaign ? 'section-recommendations' : null,
  };

  // 5. HUMAN APPROVAL — PLAN REVIEW (+ REJECT -> REVISE PLAN BRANCH)
  let planApprovalState = 'pending';
  let planApprovalBadge = null;
  let planApprovalDesc =
    'LangGraph pauses via interrupt() so a Marketing User can approve or reject the plan.';

  if (hasCampaign && hasRecommendations) {
    if (isPlanApproved) {
      planApprovalState = 'completed';
      planApprovalBadge = 'Approved';
      planApprovalDesc = 'Human plan approval granted. Resumed LangGraph workflow and unlocked Asset Studio.';
    } else if (isPlanPendingApproval) {
      planApprovalState = 'awaiting_approval';
      planApprovalBadge = 'Awaiting Approval';
      planApprovalDesc =
        'Workflow paused at Approval 1. Review selected channels and approve or reject.';
    } else if (isPlanRejected) {
      planApprovalState = 'rejected';
      planApprovalBadge = 'Rejected';
      planApprovalDesc = rejectionReason
        ? `Plan rejected: "${rejectionReason}"`
        : 'Plan rejected. Revise channels/budgets and start a new approval workflow.';
    } else if (selectedCount > 0 && !hasValidationIssue) {
      planApprovalState = 'active';
      planApprovalBadge = 'Ready to submit';
      planApprovalDesc = 'Click Submit Plan for Approval to pause at Approval 1 for review.';
    }
  }

  const planApprovalNode = {
    id: 'plan_approval',
    label: 'Human Approval — Plan Review',
    isApproval: true,
    approvalStage: 1,
    description: planApprovalDesc,
    state: planApprovalState,
    badgeText: planApprovalBadge,
    sectionId:
      isPlanPendingApproval || isPlanRejected || isPlanApproved
        ? 'section-plan-approval'
        : hasCampaign
          ? 'section-recommendations'
          : null,
    branch: {
      id: 'revise_plan',
      label: 'Revise Plan',
      branchTag: 'On Reject',
      active: isPlanRejected,
      description: isPlanRejected
        ? rejectionReason || 'Revise channel selections and budgets, then resubmit.'
        : 'If rejected, workflow returns to channel selection for revision.',
      sectionId: hasCampaign ? 'section-recommendations' : null,
    },
  };

  // 6. GENERATE MARKETING ASSETS
  const hasAssets = assets.length > 0;
  const missingAssetsCount = readiness?.missingCount ?? 0;
  let generateAssetsState = 'pending';
  let generateAssetsBadge = null;
  let generateAssetsDesc =
    'Generates structured Ad Copy, Landing Page, and Registration Form assets.';

  if (isPlanApproved) {
    if (generatingAssets) {
      generateAssetsState = 'active';
      generateAssetsBadge = 'Generating';
      generateAssetsDesc = 'Generating structured channel Ad Copy, Landing Page, and Registration Form.';
    } else if (!hasAssets) {
      generateAssetsState = 'active';
      generateAssetsBadge = 'Next';
      generateAssetsDesc = 'Plan approved. Click Generate Campaign Assets in Asset Studio.';
    } else if (readiness && missingAssetsCount > 0) {
      generateAssetsState = 'active';
      generateAssetsBadge = `${missingAssetsCount} missing`;
      generateAssetsDesc = `${missingAssetsCount} required asset(s) missing for your selected channels.`;
    } else {
      generateAssetsState = 'completed';
      generateAssetsBadge = `${assets.length} generated`;
      generateAssetsDesc = `${assets.length} campaign assets ready for compliance review.`;
    }
  }

  const generateAssetsNode = {
    id: 'generate_assets',
    label: 'Generate Marketing Assets',
    description: generateAssetsDesc,
    state: generateAssetsState,
    badgeText: generateAssetsBadge,
    sectionId: hasCampaign ? 'section-asset-studio' : null,
  };

  // 7. HUMAN APPROVAL — ASSET REVIEW
  const assetTotalCount =
    readiness && readiness.requiredCount > 0 ? readiness.requiredCount : assets.length;
  const assetApprovedCount = isLaunched && readiness?.requiredCount > 0
    ? readiness.requiredCount
    : readiness && readiness.requiredCount > 0
      ? readiness.approvedCount
      : assets.filter((item) => item.status === 'APPROVED').length;
  const assetProgressRatio =
    assetTotalCount > 0 ? Math.round((assetApprovedCount / assetTotalCount) * 100) : 0;
  const assetCountLabel =
    assetTotalCount > 0 ? `${assetApprovedCount} of ${assetTotalCount} approved` : null;

  let assetApprovalState = 'pending';
  let assetApprovalBadge = null;
  let assetApprovalDesc =
    'Review, edit, and approve every Ad Copy, Landing Page, and Registration Form asset.';

  if (isPlanApproved && hasAssets) {
    const allReadinessAssetsApproved = Boolean(
      readiness &&
        readiness.requiredCount > 0 &&
        readiness.approvedCount === readiness.requiredCount &&
        readiness.missingCount === 0 &&
        readiness.pendingCount === 0 &&
        (readiness.outdatedAssets?.length || 0) === 0
    );
    const allRawAssetsApproved =
      !readiness && assets.length > 0 && assets.every((item) => item.status === 'APPROVED');

    if (isLaunched || allReadinessAssetsApproved || allRawAssetsApproved) {
      assetApprovalState = 'completed';
      assetApprovalBadge = assetCountLabel || 'All approved';
      assetApprovalDesc = 'All required marketing assets passed server validation and are approved.';
    } else {
      assetApprovalState = 'awaiting_approval';
      assetApprovalBadge = assetCountLabel || 'Review needed';
      const outdatedCount = readiness?.outdatedAssets?.length || 0;
      if (outdatedCount > 0) {
        assetApprovalDesc = `${outdatedCount} asset(s) have outdated approvals and must be re-approved.`;
      } else {
        assetApprovalDesc = `${assetApprovedCount} of ${assetTotalCount} required assets approved. Approve remaining assets to unlock launch.`;
      }
    }
  }

  const assetApprovalNode = {
    id: 'asset_approval',
    label: 'Human Approval — Asset Review',
    isApproval: true,
    approvalStage: 2,
    description: assetApprovalDesc,
    state: assetApprovalState,
    badgeText: assetApprovalBadge,
    progressText: assetCountLabel,
    progressValue: assetProgressRatio,
    sectionId: hasCampaign ? 'section-asset-studio' : null,
  };

  // 8. LAUNCH CAMPAIGN
  const blockerCount = readiness?.blockers?.length || 0;
  let launchState = 'pending';
  let launchBadge = null;
  let launchDesc =
    'Simulated launch activates once plan and every required asset are approved.';

  if (isLaunched) {
    launchState = 'completed';
    launchBadge = 'Launched';
    launchDesc = campaign.launchReference || readiness?.launchReference
      ? `Launched (${campaign.launchReference || readiness?.launchReference}). Assets locked.`
      : 'Simulated campaign launch completed.';
  } else if (launching) {
    launchState = 'active';
    launchBadge = 'Launching';
    launchDesc = 'Executing idempotent simulated launch on the server...';
  } else if (readiness?.ready) {
    launchState = 'active';
    launchBadge = 'Ready';
    launchDesc = 'All approval checks passed. Confirm launch in Simulated Campaign Launch.';
  } else if (isPlanApproved && blockerCount > 0) {
    launchState = 'pending';
    launchBadge = `Blocked (${blockerCount})`;
    launchDesc = readiness.blockers[0];
  }

  const launchNode = {
    id: 'launch_campaign',
    label: 'Launch Campaign',
    description: launchDesc,
    state: launchState,
    badgeText: launchBadge,
    blockerCount: !isLaunched && isPlanApproved ? blockerCount : 0,
    firstBlocker: !isLaunched && isPlanApproved && blockerCount > 0 ? readiness.blockers[0] : null,
    sectionId: hasCampaign ? 'section-launch' : null,
  };

  // 9. END
  const endNode = {
    id: 'end',
    label: 'End',
    description: isLaunched
      ? 'Campaign workflow completed and audit trail recorded.'
      : 'Reached once simulated campaign launch succeeds.',
    state: isLaunched ? 'completed' : 'pending',
    sectionId: isLaunched ? 'section-launch' : null,
  };

  const nodes = [
    startNode,
    createNode,
    aiRecommendationsNode,
    selectChannelsNode,
    planApprovalNode,
    generateAssetsNode,
    assetApprovalNode,
    launchNode,
    endNode,
  ];

  const milestoneIds = [
    'create_campaign',
    'ai_recommendations',
    'select_channels',
    'plan_approval',
    'generate_assets',
    'asset_approval',
    'launch_campaign',
  ];
  const milestoneNodes = nodes.filter((node) => milestoneIds.includes(node.id));
  const completedMilestones = milestoneNodes.filter((node) => node.state === 'completed').length;
  const percentComplete = Math.round((completedMilestones / milestoneNodes.length) * 100);

  const activeNode =
    nodes.find(
      (node) =>
        node.state === 'awaiting_approval' ||
        node.state === 'rejected' ||
        node.state === 'active'
    ) || (isLaunched ? endNode : createNode);

  let currentPhaseLabel = activeNode.label;
  if (isPlanRejected) {
    currentPhaseLabel = 'Plan Rejected — Revise & Resubmit';
  } else if (isLaunched) {
    currentPhaseLabel = 'Launched';
  }

  return {
    nodes,
    hasCampaign,
    isLaunched,
    isPlanRejected,
    currentPhaseLabel,
    completedMilestones,
    totalMilestones: milestoneNodes.length,
    percentComplete,
  };
}
