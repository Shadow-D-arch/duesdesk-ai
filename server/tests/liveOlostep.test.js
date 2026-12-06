import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const hasLiveOlostepKey = Boolean(String(env.olostepApiKey || '').trim());

describe.skipIf(!hasLiveOlostepKey)('Opt-in Live Olostep Guidance Smoke Test', () => {
  it('fetches 1 official guidance source via Olostep and prints only status, latency, and URL', async () => {
    const app = createApp({ disableRateLimit: true });

    const startedAt = Date.now();
    const res = await request(app).get('/api/guidance?topics=msme_odr');
    const latencyMs = Date.now() - startedAt;
    const item = res.body?.items?.[0];

    console.info('[Live Olostep Smoke]', {
      status: item?.status || `http_${res.status}`,
      latencyMs,
      url: item?.sourceUrl || 'unknown',
    });

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(['live', 'cached', 'no_relevant_passage', 'unavailable']).toContain(
      item.status
    );
  }, 100000);
});
