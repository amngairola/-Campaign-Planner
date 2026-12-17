import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { getEnvConfig } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import plannerRoutes from './routes/plannerRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';

export function createApp() {
  const app = express();
  const { clientUrl } = getEnvConfig();

  app.use(helmet());
  app.use(
    cors({
      origin: clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '16kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      success: true,
      status: 'ok',
      service: 'edmo360-campaign-planner-api',
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/planner', plannerRoutes);
  app.use('/api/campaigns', campaignRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
