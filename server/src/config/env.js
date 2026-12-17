import dotenv from 'dotenv';

dotenv.config();

const REQUIRED_ENV_VARS = ['JWT_SECRET', 'MONGODB_URI'];

/**
 * Normalizes comma-separated origin URLs, removing surrounding whitespace and trailing slashes.
 */
export function parseAllowedOrigins(rawValue) {
  const raw = rawValue || 'http://localhost:5173';
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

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
  const nodeEnv = (process.env.NODE_ENV || 'development').trim().toLowerCase();
  const clientUrls = parseAllowedOrigins(process.env.CLIENT_URL);

  return {
    port: Number(process.env.PORT) || 5000,
    nodeEnv,
    isProduction: nodeEnv === 'production',
    mongodbUri: (process.env.MONGODB_URI || '').trim(),
    jwtSecret: (process.env.JWT_SECRET || '').trim(),
    jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '1d').trim(),
    cookieName: (process.env.COOKIE_NAME || 'edmo360_token').trim(),
    clientUrl: clientUrls[0] || 'http://localhost:5173',
    clientUrls,
    aiProvider: (process.env.AI_PROVIDER || 'template').trim().toLowerCase(),
    geminiApiKey: (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim(),
    geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  };
}
