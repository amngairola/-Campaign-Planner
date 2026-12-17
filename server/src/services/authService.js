import User from '../models/User.js';
import { AppError } from '../utils/errors.js';
import { ROLES } from '../utils/roles.js';
import { signAccessToken } from '../utils/jwt.js';

/**
 * Formats a user document into a safe public DTO without sensitive fields.
 */
export function sanitizeUser(user) {
  return {
    id: user._id ? user._id.toString() : user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/**
 * Registers a new Marketing User account.
 * Client-supplied roles are ignored to enforce registration restriction.
 */
export async function registerMarketingUser({ name, email, password }) {
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const user = await User.create({
    name,
    email,
    password,
    role: ROLES.MARKETING_USER,
  });

  const token = signAccessToken(user);
  return { user: sanitizeUser(user), token };
}

/**
 * Authenticates an existing user by email and password.
 */
export async function authenticateUser({ email, password }) {
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signAccessToken(user);
  return { user: sanitizeUser(user), token };
}
