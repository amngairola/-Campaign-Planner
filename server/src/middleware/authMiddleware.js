import User from '../models/User.js';
import { getEnvConfig } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { sanitizeUser } from '../services/authService.js';

/**
 * Verifies the HttpOnly JWT cookie and loads the authoritative user record from MongoDB.
 */
export async function authenticate(req, _res, next) {
  try {
    const { cookieName } = getEnvConfig();
    const token = req.cookies?.[cookieName];

    if (!token) {
      throw new AppError('Authentication required. Please log in.', 401);
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError('Invalid or expired authentication token.', 401);
    }

    if (!payload?.sub) {
      throw new AppError('Invalid authentication token payload.', 401);
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError('Authenticated user account no longer exists.', 401);
    }

    req.user = sanitizeUser(user);
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Enforces role-based access control using the verified database user's role.
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('Access denied. You do not have permission to access this resource.', 403)
      );
    }

    return next();
  };
}
