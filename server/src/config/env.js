import dotenv from 'dotenv';

dotenv.config();

const REQUIRED_ENV_VARS = ['JWT_SECRET', 'MONGODB_URI'];

/**
 * Validates required environment variables before the server starts handling requests.
 */
export function validateEnv() {
  const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}. Check your .env file.`
    );
  }
}

export function getEnvConfig() {
  return {
    port: Number(process.env.PORT) || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    isProduction: process.env.NODE_ENV === 'production',
    mongodbUri: process.env.MONGODB_URI,
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
    cookieName: process.env.COOKIE_NAME || 'edmo360_token',
    clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
    aiProvider: (process.env.AI_PROVIDER || 'template').toLowerCase(),
    geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  };
}
