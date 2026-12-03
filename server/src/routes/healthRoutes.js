import { Router } from 'express';

const router = Router();

/**
 * Health check endpoint used to verify the backend server is reachable.
 * Returns the exact Phase 1 Step 1 contract payload.
 */
router.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    application: 'DuesDesk',
  });
});

export default router;
