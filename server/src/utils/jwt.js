import jwt from 'jsonwebtoken';
import { getEnvConfig } from '../config/env.js';

/**
 * Signs a JWT containing the user identifier as subject.
 * Authoritative roles are verified from the database on each request.
 */
export function signAccessToken(user) {
  const { jwtSecret, jwtExpiresIn } = getEnvConfig();
  return jwt.sign(
    {
      sub: user._id ? user._id.toString() : user.id,
      role: user.role,
    },
    jwtSecret,
    { expiresIn: jwtExpiresIn }
  );
}

export function verifyAccessToken(token) {
  const { jwtSecret } = getEnvConfig();
  return jwt.verify(token, jwtSecret);
}

function isHttpsRequest(req) {
  if (!req) return false;
  if (req.secure) return true;
  const forwardedProto = req.get?.('x-forwarded-proto') || req.headers?.['x-forwarded-proto'];
  return typeof forwardedProto === 'string' && forwardedProto.toLowerCase().includes('https');
}

/**
 * Computes consistent cookie options for both setting and clearing the JWT cookie.
 * Uses SameSite=None + Secure + Partitioned (CHIPS) on production or HTTPS-proxied requests
 * so cross-origin Vercel -> Render requests retain HttpOnly session cookies.
 */
export function getAuthCookieOptions(req) {
  const { isProduction } = getEnvConfig();
  const useCrossSiteHttpsCookie = isProduction || isHttpsRequest(req);

  if (useCrossSiteHttpsCookie) {
    return {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    };
  }

  return {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}
