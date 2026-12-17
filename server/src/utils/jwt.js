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

/**
 * Computes consistent cookie options for both setting and clearing the JWT cookie.
 */
export function getAuthCookieOptions() {
  const { isProduction } = getEnvConfig();
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}
