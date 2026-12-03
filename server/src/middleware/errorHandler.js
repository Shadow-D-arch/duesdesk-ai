import { env } from '../config/env.js';

/**
 * Handles requests to undefined routes with a consistent JSON 404 response.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    status: 'error',
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Global Express error-handling middleware.
 * Avoids leaking internal stack traces when running in production.
 */
export function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || err.status || 500;
  const isProduction = env.nodeEnv === 'production';

  if (!isProduction) {
    console.error('[DuesDesk Server Error]', err);
  }

  res.status(statusCode).json({
    status: 'error',
    message: isProduction && statusCode === 500
      ? 'Internal server error'
      : err.message || 'Internal server error',
  });
}
