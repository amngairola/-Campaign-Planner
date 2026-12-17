import { getEnvConfig } from '../config/env.js';
import { getAuthCookieOptions } from '../utils/jwt.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateLoginInput, validateRegisterInput } from '../validators/authValidator.js';
import { authenticateUser, registerMarketingUser } from '../services/authService.js';

export const register = asyncHandler(async (req, res) => {
  const validatedInput = validateRegisterInput(req.body);
  const { user, token } = await registerMarketingUser(validatedInput);
  const { cookieName } = getEnvConfig();

  res.cookie(cookieName, token, getAuthCookieOptions(req));

  res.status(201).json({
    success: true,
    message: 'Marketing user account registered successfully.',
    user,
  });
});

export const login = asyncHandler(async (req, res) => {
  const validatedInput = validateLoginInput(req.body);
  const { user, token } = await authenticateUser(validatedInput);
  const { cookieName } = getEnvConfig();

  res.cookie(cookieName, token, getAuthCookieOptions(req));

  res.status(200).json({
    success: true,
    message: 'Logged in successfully.',
    user,
  });
});

export function logout(req, res) {
  const { cookieName } = getEnvConfig();
  const { maxAge: _maxAge, ...clearOptions } = getAuthCookieOptions(req);

  res.clearCookie(cookieName, clearOptions);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
}

export function getMe(req, res) {
  res.status(200).json({
    success: true,
    user: req.user,
  });
}
