import {
  approveCampaignWorkflow,
  getCampaignWorkflowStatus,
  rejectCampaignWorkflow,
  runCampaignPlanningWorkflow,
} from '../services/workflowService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const runWorkflow = asyncHandler(async (req, res) => {
  const regenerate =
    req.body?.regenerate === true || req.query?.regenerate === 'true';
  const skipGeneration = req.body?.skipGeneration === true;
  const requireApproval = req.body?.requireApproval === true;

  const workflowResult = await runCampaignPlanningWorkflow(req.params.id, req.user.id, {
    regenerate,
    skipGeneration,
    requireApproval,
  });

  const message =
    workflowResult.workflowStatus === 'PENDING_APPROVAL'
      ? 'Campaign plan is paused and awaiting Marketing User approval.'
      : workflowResult.workflowStatus === 'COMPLETED'
        ? 'Campaign planning workflow completed.'
        : 'Campaign planning workflow executed with validation feedback.';

  res.status(200).json({
    success: true,
    message,
    data: workflowResult,
  });
});

export const approveWorkflow = asyncHandler(async (req, res) => {
  const data = await approveCampaignWorkflow(req.params.id, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Campaign plan approved successfully.',
    data,
  });
});

export const rejectWorkflow = asyncHandler(async (req, res) => {
  const data = await rejectCampaignWorkflow(req.params.id, req.user.id, req.body || {});

  res.status(200).json({
    success: true,
    message: 'Campaign plan rejected. You may revise selections and resubmit.',
    data,
  });
});

export const getWorkflowStatus = asyncHandler(async (req, res) => {
  const data = await getCampaignWorkflowStatus(req.params.id, req.user.id);

  res.status(200).json({
    success: true,
    data,
  });
});
