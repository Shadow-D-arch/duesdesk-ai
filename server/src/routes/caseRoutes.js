import express from 'express';
import { z } from 'zod';
import { createSchemas } from '../../../shared/schemas/createSchemas.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const { CreateCaseInputSchema } = createSchemas(z);

/**
 * Validates case-creation inputs server-side using the exact shared Zod schema
 * so direct API submissions cannot bypass frontend plausibility checks.
 */
export function createCaseRouter() {
  const router = express.Router();

  function handleValidation(req, res, successStatus = 200) {
    const parsed = CreateCaseInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const fieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path?.[0] ? String(issue.path[0]) : 'form';
        if (!fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      const firstMessage = parsed.error.issues[0]?.message || 'Invalid case input.';
      return res.status(400).json({
        status: 'error',
        message: firstMessage,
        fieldErrors,
      });
    }

    return res.status(successStatus).json({
      status: 'ok',
      caseInput: parsed.data,
    });
  }

  router.post(
    '/cases/validate',
    asyncHandler(async (req, res) => handleValidation(req, res, 200))
  );

  router.post(
    '/cases',
    asyncHandler(async (req, res) => handleValidation(req, res, 201))
  );

  return router;
}

export default createCaseRouter();
