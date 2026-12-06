import { env } from '../config/env.js';

/**
 * Handles requests to undefined routes with a consistent JSON 404 response.
 */
export function notFoundHandler(_req, res) {
  res.status(404).json({
    status: 'error',
    message: 'Requested endpoint not found.',
  });
}

/**
 * Global Express error-handling middleware.
 * Never returns internal stack traces, filesystem paths, or environment values to callers.
 */
export function errorHandler(err, _req, res, _next) {
  const rawCode = err?.statusCode || err?.status || 500;
  const statusCode =
    Number.isInteger(rawCode) && rawCode >= 400 && rawCode <= 599 ? rawCode : 500;

  console.error('[DuesDesk Server Error]', {
    statusCode,
    code: err?.code || 'ERR_INTERNAL',
  });

  if (statusCode >= 500) {
    return res.status(statusCode).json({
      status: 'error',
      message: 'Internal server error',
    });
  }

  return res.status(statusCode).json({
    status: 'error',
    message: err?.message || 'Request rejected',
  });
}
