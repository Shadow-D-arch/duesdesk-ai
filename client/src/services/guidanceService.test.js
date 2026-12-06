import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOfficialGuidance } from './guidanceService.js';

describe('guidanceService — per-source progress with concurrency 2', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches 4 topics with concurrency <= 2 and emits "Fetching 1..4 of 4..." progress labels', async () => {
    let active = 0;
    let maxActive = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 15));
      const topic = decodeURIComponent(String(url).split('topics=')[1] || '');
      active -= 1;

      return new Response(
        JSON.stringify({
          status: 'ok',
          disclaimer: 'Informational, not legal advice',
          retrievedAt: '2026-12-06T05:30:00.000Z',
          items: [
            {
              topicId: topic,
              sourceTitle: `Title ${topic}`,
              sourceUrl: 'https://odr.msme.gov.in/',
              retrievedAt: '2026-12-06T05:30:00.000Z',
              excerpt: `Excerpt for ${topic}`,
              status: 'live',
              message: null,
              reason: null,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const seenLabels = [];
    const result = await fetchOfficialGuidance({
      onProgress: (p) => seenLabels.push(p.label),
    });

    expect(maxActive).toBeLessThanOrEqual(2);
    expect(result.items).toHaveLength(4);
    expect(seenLabels[0]).toBe('Fetching 1 of 4...');
    expect(seenLabels).toContain('Fetching 2 of 4...');
    expect(seenLabels).toContain('Fetching 3 of 4...');
    expect(seenLabels).toContain('Fetching 4 of 4...');
  });
});
