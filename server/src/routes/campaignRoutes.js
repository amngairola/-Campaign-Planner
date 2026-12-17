import { Router } from 'express';
import {
  approveAsset,
  editAsset,
  generateAssets,
  listAssets,
  regenerateAsset,
} from '../controllers/assetController.js';
import {
  create,
  getById,
  list,
  listLaunched,
  remove,
  update,
} from '../controllers/campaignController.js';
import {
  getLaunchReadiness,
  launch,
  listAuditLogs,
} from '../controllers/launchController.js';
import { createMemory, listMemories } from '../controllers/memoryController.js';
import {
  generate as generateRecommendations,
  list as listRecommendations,
  update as updateRecommendation,
} from '../controllers/recommendationController.js';
import {
  approveWorkflow,
  getWorkflowStatus,
  rejectWorkflow,
  runWorkflow,
} from '../controllers/workflowController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';
import { ROLES } from '../utils/roles.js';

const router = Router();

router.use(authenticate, authorize(ROLES.MARKETING_USER));

router.post('/', create);
router.get('/', list);
router.get('/launched', listLaunched);
router.get('/:id', getById);
router.patch('/:id', update);
router.delete('/:id', remove);

router.post('/:id/recommendations/generate', generateRecommendations);
router.get('/:id/recommendations', listRecommendations);
router.patch('/:id/recommendations/:recommendationId', updateRecommendation);
router.post('/:id/workflow/run', runWorkflow);
router.post('/:id/workflow/approve', approveWorkflow);
router.post('/:id/workflow/reject', rejectWorkflow);
router.get('/:id/workflow/status', getWorkflowStatus);

router.post('/:id/memories', createMemory);
router.get('/:id/memories', listMemories);

router.post('/:id/assets/generate', generateAssets);
router.get('/:id/assets', listAssets);
router.patch('/:id/assets/:assetId', editAsset);
router.post('/:id/assets/:assetId/regenerate', regenerateAsset);
router.post('/:id/assets/:assetId/approve', approveAsset);

router.get('/:id/launch/readiness', getLaunchReadiness);
router.post('/:id/launch', launch);
router.get('/:id/audit-logs', listAuditLogs);

export default router;
