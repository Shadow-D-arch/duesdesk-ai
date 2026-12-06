import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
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

  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origin === envConfig.clientOrigin) {
          return callback(null, true);
        }
        const err = new Error('Origin not allowed by CORS policy.');
        err.statusCode = 403;
        return callback(err);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));

  app.use('/api', healthRoutes);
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
