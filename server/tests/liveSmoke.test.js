import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEMO_INVOICE_PATH = path.resolve(
  __dirname,
  '../../demo-documents/case-b/invoice.pdf'
);

const hasLiveConfig = Boolean(
  env.nvidiaApiKey && env.nvidiaModel && env.nvidiaBaseUrl
);

describe.skipIf(!hasLiveConfig)('Opt-in Live NVIDIA Extraction Smoke Test', () => {
  it('calls live NVIDIA endpoint on generated Case B invoice.pdf without logging secrets or text', async () => {
    const pdfBytes = await fs.readFile(DEMO_INVOICE_PATH);
    const app = createApp({ disableRateLimit: true });

    const startedAt = Date.now();
    const res = await request(app)
      .post('/api/documents/extract')
      .attach('files', pdfBytes, 'invoice.pdf');

    const latencyMs = Date.now() - startedAt;
    const doc = res.body?.documents?.[0];

    console.info('[Live Smoke Metadata]', {
      httpStatus: res.status,
      docStatus: doc?.status,
      extractionMode: doc?.extractionMode,
      latencyMs,
    });

    expect(res.status).toBe(200);
    expect(doc).toBeDefined();
    expect(doc.extractionMode).toBe('ai_extraction');
    expect(doc.extractedAmountPaise).toBe(20000000);
  }, 35000);
});
