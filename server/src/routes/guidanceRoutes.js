import express from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { createOfficialGuidanceService } from '../services/officialGuidance.js';

export function createGuidanceRouter({
  envConfig = env,
  fetchImpl = globalThis.fetch,
  guidanceSources,
  guidanceService,
  logger = console,
  disableRateLimit = false,
} = {}) {
  const router = express.Router();

  const service =
    guidanceService ||
    createOfficialGuidanceService({
      envConfig,
      fetchImpl,
      ...(guidanceSources ? { sources: guidanceSources } : {}),
      logger,
    });

  const guidanceLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => disableRateLimit,
    handler: (_req, res) => {
      res.status(429).json({
        status: 'error',
        message: 'Too many official guidance requests. Please wait a minute and retry.',
      });
    },
  });

  router.get(
    '/guidance',
    guidanceLimiter,
    (req, res, next) => {
      // Allow up to two 45s+2s Olostep waves cleanly without premature socket timeout
      req.setTimeout?.(240000);
      res.setTimeout?.(240000);
      next();
    },
    asyncHandler(async (req, res) => {
      const rawTopicsParam = req.query.topics;
      let requestedList = [];

      if (typeof rawTopicsParam === 'string' && rawTopicsParam.trim().length > 0) {
        requestedList = rawTopicsParam.split(',').map((t) => t.trim());
      } else if (Array.isArray(rawTopicsParam)) {
        requestedList = rawTopicsParam.flatMap((v) => String(v).split(',')).map((t) => t.trim());
      }

      const validation = service.validateTopicIds(requestedList);
      if (!validation.valid) {
        return res.status(400).json({
          status: 'error',
          message: `Unknown or invalid guidance topic: "${validation.invalidTopic}".`,
        });
      }

      const payload = await service.fetchGuidanceForTopics(validation.topicIds);
      return res.status(200).json(payload);
    })
  );

  return router;
}
