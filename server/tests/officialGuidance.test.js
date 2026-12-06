import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import {
  GUIDANCE_SOURCES,
  isAllowedOfficialUrl,
} from '../src/config/guidanceSources.js';
import {
  createOfficialGuidanceService,
  MAX_GUIDANCE_CONCURRENCY,
  OLOSTEP_TIMEOUT_MS,
  TIMEOUT_RETRY_DELAY_MS,
  UNAVAILABLE_GUIDANCE_MESSAGE,
} from '../src/services/officialGuidance.js';

function makeJsonResponse(body, { status = 200 } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe('Official Guidance Service & /api/guidance', () => {
  it('enforces strict https *.gov.in and *.nic.in domain whitelist', () => {
    expect(isAllowedOfficialUrl('https://odr.msme.gov.in/')).toBe(true);
    expect(
      isAllowedOfficialUrl('https://samadhaan.msme.gov.in/MyMsme/MSEFC/MSEFC_Welcome.aspx')
    ).toBe(true);
    expect(
      isAllowedOfficialUrl('https://www.indiacode.nic.in/handle/123456789/12875')
    ).toBe(true);
    expect(isAllowedOfficialUrl('https://udyamregistration.gov.in/')).toBe(true);

    expect(isAllowedOfficialUrl('http://odr.msme.gov.in/')).toBe(false);
    expect(isAllowedOfficialUrl('https://evil.com/samadhaan')).toBe(false);
    expect(isAllowedOfficialUrl('https://gov.in.evil.com/')).toBe(false);
    expect(isAllowedOfficialUrl('https://notgov.in/')).toBe(false);
    expect(isAllowedOfficialUrl('https://user:pass@odr.msme.gov.in/')).toBe(false);
    expect(isAllowedOfficialUrl('https://127.0.0.1/')).toBe(false);
  });

  it('calls Olostep /v1/scrapes with wait option, extracts verbatim excerpt, caches 24h without leaking secrets', async () => {
    const fakeSecret = 'mock-secret-olostep-key-999';
    let currentNow = Date.parse('2026-12-06T05:00:00.000Z');
    const capturedCalls = [];
    const logs = [];

    const odrMarkdown = [
      '# Welcome to MSME ODR Portal',
      '[Home](https://odr.msme.gov.in) | [Login](https://odr.msme.gov.in/login)',
      'Under Chapter V of the MSMED Act, 2006, buyers must pay micro and small enterprise suppliers within 45 days from acceptance. For delayed payment disputes, references are handled through MSEFC conciliation and arbitration with compound interest under the Act.',
      '© Ministry of MSME, Government of India.',
    ].join('\n\n');

    const mockFetch = vi.fn(async (url, init) => {
      capturedCalls.push({ url, init, body: JSON.parse(init.body) });
      return makeJsonResponse({
        id: 'scrape_1',
        url: 'https://odr.msme.gov.in/',
        result: {
          markdown_content: odrMarkdown,
          page_metadata: {
            status_code: 200,
            title: 'MSME ODR Portal',
          },
        },
      });
    });

    const service = createOfficialGuidanceService({
      envConfig: { olostepApiKey: fakeSecret },
      fetchImpl: mockFetch,
      sources: [GUIDANCE_SOURCES[0]],
      nowFn: () => currentNow,
      logger: {
        info: (m) => logs.push(String(m)),
        warn: (m) => logs.push(String(m)),
        error: (m) => logs.push(String(m)),
      },
    });

    const app = createApp({
      envConfig: { clientOrigin: 'http://localhost:5173', olostepApiKey: fakeSecret },
      guidanceService: service,
      disableRateLimit: true,
    });

    // 1. Live request
    const res1 = await request(app).get('/api/guidance?topics=msme_odr');
    expect(res1.status).toBe(200);
    expect(res1.body.disclaimer).toBe('Informational, not legal advice');
    expect(res1.body.items).toHaveLength(1);
    const liveItem = res1.body.items[0];
    expect(liveItem.status).toBe('live');
    expect(liveItem.sourceUrl).toBe('https://odr.msme.gov.in/');
    expect(liveItem.excerpt.length).toBeGreaterThan(40);
    expect(liveItem.excerpt.length).toBeLessThanOrEqual(1200);
    expect(odrMarkdown.includes(liveItem.excerpt)).toBe(true);
    expect(capturedCalls[0].url).toBe('https://api.olostep.com/v1/scrapes');
    expect(capturedCalls[0].init.headers.Authorization).toBe(`Bearer ${fakeSecret}`);
    expect(capturedCalls[0].body).toEqual({
      url_to_scrape: 'https://odr.msme.gov.in/',
      formats: ['markdown'],
      wait_before_scraping: 2500,
    });

    // 2. Cache hit 2 hours later returns "cached" with original retrievedAt and 0 new fetches
    currentNow += 2 * 60 * 60 * 1000;
    const res2 = await request(app).get('/api/guidance?topics=msme_odr');
    expect(res2.status).toBe(200);
    expect(res2.body.items[0].status).toBe('cached');
    expect(res2.body.items[0].retrievedAt).toBe(liveItem.retrievedAt);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // 3. Cache expired after 25 hours triggers fresh live call
    currentNow += 23 * 60 * 60 * 1000;
    const res3 = await request(app).get('/api/guidance?topics=msme_odr');
    expect(res3.status).toBe(200);
    expect(res3.body.items[0].status).toBe('live');
    expect(mockFetch).toHaveBeenCalledTimes(2);

    // Never expose secret in responses or logs
    expect(JSON.stringify(res1.body)).not.toContain(fakeSecret);
    expect(JSON.stringify(res2.body)).not.toContain(fakeSecret);
    expect(logs.join('\n')).not.toContain(fakeSecret);
  });

  it('rejects non-whitelisted target domains and redirects to non-gov domains cleanly', async () => {
    const fetchDisallowedTarget = vi.fn();
    const appDisallowed = createApp({
      envConfig: { clientOrigin: 'http://localhost:5173', olostepApiKey: 'test-key' },
      fetchImpl: fetchDisallowedTarget,
      guidanceSources: [
        {
          topicId: 'bad_domain',
          sourceTitle: 'Unofficial Blog',
          sourceUrl: 'https://example-blog.com/msme-guide',
          keywords: ['delayed payment'],
        },
      ],
      disableRateLimit: true,
    });

    const badRes = await request(appDisallowed).get('/api/guidance?topics=bad_domain');
    expect(badRes.status).toBe(200);
    expect(badRes.body.items[0].status).toBe('unavailable');
    expect(badRes.body.items[0].message).toBe(UNAVAILABLE_GUIDANCE_MESSAGE);
    expect(fetchDisallowedTarget).not.toHaveBeenCalled();

    // Redirected URL outside *.gov.in / *.nic.in rejected even when Olostep returns 200
    const redirectFetch = vi.fn(async () =>
      makeJsonResponse({
        url: 'https://thirdparty-landing.com/redirect',
        result: {
          markdown_content:
            'Delayed payment information 45 days MSEFC interest statutory dispute notice text.',
          page_metadata: { status_code: 200 },
        },
      })
    );

    const appRedirect = createApp({
      envConfig: { clientOrigin: 'http://localhost:5173', olostepApiKey: 'test-key' },
      fetchImpl: redirectFetch,
      guidanceSources: [GUIDANCE_SOURCES[0]],
      disableRateLimit: true,
    });

    const redirectRes = await request(appRedirect).get('/api/guidance?topics=msme_odr');
    expect(redirectRes.status).toBe(200);
    expect(redirectRes.body.items[0].status).toBe('unavailable');
    expect(redirectRes.body.items[0].excerpt).toBe('');
    expect(redirectRes.body.items[0].message).toBe(UNAVAILABLE_GUIDANCE_MESSAGE);
    expect(redirectRes.body.items[0].reason).toMatch(/redirected outside/i);
  });

  it('handles 45s timeout with 1 automatic 2s retry, 401/429/500, malformed JSON, and caches failures <= 5 minutes without crashing', async () => {
    expect(OLOSTEP_TIMEOUT_MS).toBe(45_000);
    expect(TIMEOUT_RETRY_DELAY_MS).toBe(2_000);
    expect(MAX_GUIDANCE_CONCURRENCY).toBe(2);

    // 1. Timeout on attempt 0 retries once and succeeds if retry succeeds
    let timeoutOnceCalls = 0;
    const retrySuccessService = createOfficialGuidanceService({
      envConfig: { olostepApiKey: 'test-key' },
      retryDelayMs: 10,
      sources: [GUIDANCE_SOURCES[0]],
      fetchImpl: vi.fn(async () => {
        timeoutOnceCalls += 1;
        if (timeoutOnceCalls === 1) {
          const err = new Error('The operation was aborted due to timeout');
          err.name = 'AbortError';
          throw err;
        }
        return makeJsonResponse({
          url: 'https://odr.msme.gov.in/',
          result: {
            markdown_content:
              'MSME ODR delayed payment portal enables dispute resolution and 45 days statutory payment tracking.',
            page_metadata: { status_code: 200 },
          },
        });
      }),
    });
    const retrySuccessRes = await retrySuccessService.fetchGuidanceForTopics(['msme_odr']);
    expect(timeoutOnceCalls).toBe(2);
    expect(retrySuccessRes.items[0].status).toBe('live');
    expect(retrySuccessRes.items[0].excerpt).toContain('45 days');

    // 2. Repeated timeouts retry only once (2 calls total), report 45000 ms timeout, and cache <= 5 min
    const scenarios = [
      {
        name: 'timeout',
        expectedCallsOnFirstRequest: 2,
        expectedReasonMatch: /45000 ms \(retried once\)/,
        impl: async () => {
          const err = new Error('The operation was aborted due to timeout');
          err.name = 'AbortError';
          throw err;
        },
      },
      {
        name: 'http-401',
        expectedCallsOnFirstRequest: 1,
        impl: async () => makeJsonResponse({ error: 'Unauthorized with key bad_secret' }, { status: 401 }),
      },
      {
        name: 'http-429',
        expectedCallsOnFirstRequest: 1,
        impl: async () => makeJsonResponse({ error: 'Rate limit exceeded' }, { status: 429 }),
      },
      {
        name: 'http-500',
        expectedCallsOnFirstRequest: 1,
        impl: async () => makeJsonResponse({ error: 'Internal server error' }, { status: 500 }),
      },
      {
        name: 'malformed-json',
        expectedCallsOnFirstRequest: 1,
        impl: async () => ({
          ok: true,
          status: 200,
          json: async () => {
            throw new SyntaxError('Unexpected token < in JSON');
          },
        }),
      },
    ];

    for (const sc of scenarios) {
      const secret = 'mock-secret-olostep-key-stay';
      const logs = [];
      let clock = Date.parse('2026-12-06T06:00:00.000Z');
      const fetchSpy = vi.fn(sc.impl);
      const service = createOfficialGuidanceService({
        envConfig: { olostepApiKey: secret },
        fetchImpl: fetchSpy,
        retryDelayMs: 5,
        sources: [GUIDANCE_SOURCES[0]],
        nowFn: () => clock,
        logger: {
          info: (m) => logs.push(String(m)),
          warn: (m) => logs.push(String(m)),
          error: (m) => logs.push(String(m)),
        },
      });

      expect(service.getCacheTtlBounds().failureTtlMs).toBeLessThanOrEqual(5 * 60 * 1000);

      const app = createApp({
        envConfig: { clientOrigin: 'http://localhost:5173', olostepApiKey: secret },
        guidanceService: service,
        disableRateLimit: true,
      });

      const res = await request(app).get('/api/guidance?topics=msme_odr');
      expect(res.status, sc.name).toBe(200);
      expect(fetchSpy, sc.name).toHaveBeenCalledTimes(sc.expectedCallsOnFirstRequest);
      if (sc.expectedReasonMatch) {
        expect(res.body.items[0].reason, sc.name).toMatch(sc.expectedReasonMatch);
      }
      expect(res.body.items[0].status, sc.name).toBe('unavailable');
      expect(res.body.items[0].message, sc.name).toBe(UNAVAILABLE_GUIDANCE_MESSAGE);
      expect(res.body.items[0].excerpt, sc.name).toBe('');
      expect(JSON.stringify(res.body)).not.toContain(secret);
      expect(logs.join('\n')).not.toContain(secret);

      // Failure cache must expire within <= 5 minutes
      clock += 5 * 60 * 1000 + 1000;
      await request(app).get('/api/guidance?topics=msme_odr');
      expect(fetchSpy, `${sc.name} after cache expiry`).toHaveBeenCalledTimes(
        sc.expectedCallsOnFirstRequest * 2
      );
    }
  });

  it('never crashes when OLOSTEP_API_KEY is missing and rejects unknown topic IDs with 400', async () => {
    const app = createApp({
      envConfig: { clientOrigin: 'http://localhost:5173', olostepApiKey: undefined },
      fetchImpl: vi.fn(),
      disableRateLimit: true,
    });

    const missingKeyRes = await request(app).get('/api/guidance');
    expect(missingKeyRes.status).toBe(200);
    expect(missingKeyRes.body.items).toHaveLength(4);
    for (const item of missingKeyRes.body.items) {
      expect(item.status).toBe('unavailable');
      expect(item.message).toBe(UNAVAILABLE_GUIDANCE_MESSAGE);
      expect(item.sourceUrl).toMatch(/^https:\/\//);
    }

    const badTopicRes = await request(app).get('/api/guidance?topics=non_existent_topic');
    expect(badTopicRes.status).toBe(400);
    expect(badTopicRes.body.status).toBe('error');
  });

  it('returns no_relevant_passage with link-only when page is short/unmatched and keeps healthy sources working with concurrency <= 2', async () => {
    let activeRequests = 0;
    let maxConcurrent = 0;

    const mockFetch = vi.fn(async (_url, init) => {
      activeRequests += 1;
      maxConcurrent = Math.max(maxConcurrent, activeRequests);
      await new Promise((r) => setTimeout(r, 25));

      const body = JSON.parse(init.body);
      activeRequests -= 1;

      if (body.url_to_scrape.includes('odr.msme.gov.in')) {
        return makeJsonResponse({
          url: body.url_to_scrape,
          result: {
            markdown_content:
              'MSME ODR Portal provides online delayed payment dispute resolution, MSEFC conciliation, and statutory 45 days payment tracking.',
            page_metadata: { status_code: 200 },
          },
        });
      }

      if (body.url_to_scrape.includes('samadhaan.msme.gov.in')) {
        return makeJsonResponse({
          url: body.url_to_scrape,
          result: {
            markdown_content:
              'Under the MSMED Act, buyer delay beyond 45 days accrues compound interest and may be referred to MSEFC via Samadhaan.',
            page_metadata: { status_code: 200 },
          },
        });
      }

      if (body.url_to_scrape.includes('indiacode.nic.in')) {
        // Simulates handle pointing to wrong/unverified statute page
        return makeJsonResponse({
          url: body.url_to_scrape,
          result: {
            markdown_content:
              'The Motor Vehicles Act, 1988 regulates road transport licensing and traffic penalties across India.',
            page_metadata: { status_code: 200, title: 'Motor Vehicles Act' },
          },
        });
      }

      // Udyam homepage with navbar links mentioning Samadhaan + zero delayed-payment prose (must reject navbar boilerplate -> no_relevant_passage)
      return makeJsonResponse({
        url: body.url_to_scrape,
        result: {
          markdown_content: [
            '[MSME Ministry](https://msme.gov.in/) [MSME Samadhaan](https://samadhaan.msme.gov.in/) [MSME Sambandh](https://sambandh.msme.gov.in/) [MSME Dashboard](https://dashboard.msme.gov.in/)',
            'Udyam Registration Portal. Free online entrepreneur self-declaration portal. Welcome to Ministry Portal. Enter Aadhaar Number and PAN verification captcha below to log in.',
          ].join('\n\n'),
          page_metadata: { status_code: 200, title: 'Udyam Registration' },
        },
      });
    });

    const app = createApp({
      envConfig: { clientOrigin: 'http://localhost:5173', olostepApiKey: 'test-key' },
      fetchImpl: mockFetch,
      disableRateLimit: true,
    });

    const res = await request(app).get('/api/guidance');
    expect(res.status).toBe(200);
    expect(maxConcurrent).toBeLessThanOrEqual(2);
    expect(res.body.items.map((i) => i.topicId)).toEqual([
      'msme_odr',
      'samadhaan_portal',
      'msmed_act',
      'udyam_registration',
    ]);

    const byId = Object.fromEntries(res.body.items.map((i) => [i.topicId, i]));
    expect(byId.msme_odr.status).toBe('live');
    expect(byId.msme_odr.excerpt).toContain('45 days');

    expect(byId.samadhaan_portal.status).toBe('live');
    expect(byId.samadhaan_portal.excerpt).toContain('MSEFC');

    // Unverified India Code handle marked unavailable cleanly while other sources succeed
    expect(byId.msmed_act.status).toBe('unavailable');
    expect(byId.msmed_act.excerpt).toBe('');

    // Udyam with no delayed-payment keyword match returns no_relevant_passage (never arbitrary slice)
    expect(byId.udyam_registration.status).toBe('no_relevant_passage');
    expect(byId.udyam_registration.excerpt).toBe('');
  });
});
