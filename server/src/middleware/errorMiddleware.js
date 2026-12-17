import { getEnvConfig } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function errorHandler(err, _req, res, _next) {
  const { isProduction } = getEnvConfig();

  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error.';
  let details = err.details;

  if (err.code === 11000) {
    statusCode = 409;
    message = err.keyPattern?.email
      ? 'An account with this email already exists.'
      : 'A resource with this unique identifier already exists.';
    details = undefined;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    const messages = Object.values(err.errors).map((item) => item.message);
    message = messages[0] || 'Validation failed.';
    details = messages;
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid resource identifier.';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Invalid or expired authentication token.';
  }

  if (statusCode === 500 && isProduction) {
    message = 'Internal server error.';
  }

  const payload = {
    success: false,
    message,
  };

  if (details && details.length > 0) {
    payload.errors = details;
  }

  res.status(statusCode).json(payload);
}
