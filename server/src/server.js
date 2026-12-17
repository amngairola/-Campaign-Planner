import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { getEnvConfig, validateEnv } from './config/env.js';

async function startServer() {
  validateEnv();
  const { port, mongodbUri, nodeEnv } = getEnvConfig();

  await connectDB(mongodbUri);
  console.log('Connected to MongoDB');

  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`EDMO 360 API server running in ${nodeEnv} mode on http://localhost:${port}`);
  });

  const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('Failed to start server:', error.message);
  process.exit(1);
});
