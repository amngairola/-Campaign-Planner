import { AppError } from '../utils/errors.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Validates and normalizes user registration input.
 */
export function validateRegisterInput(body = {}) {
  const errors = [];
  const name = normalizeString(body.name);
  const email = normalizeString(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 100) {
    errors.push('Name must be between 2 and 100 characters.');
  }

  if (!EMAIL_REGEX.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long.');
  }

  if (errors.length > 0) {
    throw new AppError(errors[0], 400, errors);
  }

  return { name, email, password };
}

/**
 * Validates and normalizes login input.
 */
export function validateLoginInput(body = {}) {
  const errors = [];
  const email = normalizeString(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_REGEX.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  if (!password) {
    errors.push('Password is required.');
  }

  if (errors.length > 0) {
    throw new AppError(errors[0], 400, errors);
  }

  return { email, password };
}
