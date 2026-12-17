import { Router } from 'express';
import { getDashboard } from '../controllers/plannerController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';
import { ROLES } from '../utils/roles.js';

const router = Router();

router.get('/dashboard', authenticate, authorize(ROLES.MARKETING_USER), getDashboard);

export default router;
