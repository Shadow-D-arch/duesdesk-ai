import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import caseRoutes from './routes/caseRoutes.js';
import { createDocumentRouter } from './routes/documentRoutes.js';
import { createGuidanceRouter } from './routes/guidanceRoutes.js';
import healthRoutes from './routes/healthRoutes.js';

/**
 * Builds and configures the Express application without binding to a port,
 * making it easy to inspect, test, or inject dependencies independently.
 */
export function createApp({
  envConfig = env,
  fetchImpl,
  guidanceSources,
  guidanceService,
  extractTextFn,
  logger,
  disableRateLimit = false,
} = {}) {
  const app = express();

  if (process.env.VERCEL) {
    app.set('trust proxy', 1);
  }

  app.use(helmet());

  const configuredOrigins = new Set(
    String(envConfig.clientOrigin || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  );
  for (const vercelHost of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (vercelHost && typeof vercelHost === 'string') {
      configuredOrigins.add(`https://${vercelHost.replace(/^https?:\/\//, '').trim()}`);
    }
  }

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

      if (!origin || configuredOrigins.has(origin)) {
        return callback(null, { origin: true, methods });
      }

      const forwardedHost = String(
        req.headers['x-forwarded-host'] || req.headers.host || ''
      )
        .split(',')[0]
        .trim();

      try {
        const parsed = new URL(origin);
        if (
          forwardedHost &&
          (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
          parsed.host === forwardedHost
        ) {
          return callback(null, { origin: true, methods });
        }
      } catch {
        // Invalid Origin URL stays rejected below.
      }

      const err = new Error('Origin not allowed by CORS policy.');
      err.statusCode = 403;
      return callback(err);
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));

  app.use('/api', healthRoutes);
  app.use('/api', caseRoutes);
  app.use(
    '/api',
    createDocumentRouter({
      envConfig,
      fetchImpl,
      extractTextFn,
      logger,
      disableRateLimit,
    })
  );
  app.use(
    '/api',
    createGuidanceRouter({
      envConfig,
      fetchImpl,
      guidanceSources,
      guidanceService,
      logger,
      disableRateLimit,
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
