import {
  ALLOWED_OFFICIAL_DOMAINS,
  DEFAULT_TOPIC_IDS,
  GUIDANCE_SOURCES,
  isAllowedOfficialUrl,
} from '../config/guidanceSources.js';

export const OLOSTEP_SCRAPES_URL = 'https://api.olostep.com/v1/scrapes';
export const OLOSTEP_TIMEOUT_MS = 45_000;
export const TIMEOUT_RETRY_DELAY_MS = 2_000;
export const MAX_TIMEOUT_RETRIES = 1;
export const WAIT_BEFORE_SCRAPING_MS = 2500;
export const SUCCESS_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MAX_FAILURE_CACHE_TTL_MS = 5 * 60 * 1000; // <= 5 minutes
export const FAILURE_CACHE_TTL_MS = 3 * 60 * 1000;
export const MAX_GUIDANCE_CONCURRENCY = 2;
export const MAX_EXCERPT_CHARS = 1200;
export const MIN_MARKDOWN_CHARS = 80;

export const GUIDANCE_DISCLAIMER = 'Informational, not legal advice';
export const UNAVAILABLE_GUIDANCE_MESSAGE =
  'Could not retrieve official guidance right now. Verify directly on the official source.';
export const NO_PASSAGE_GUIDANCE_MESSAGE =
  'No matching delayed-payment passage found on the retrieved page. Verify directly on the official source.';

function redactSecret(text, secret) {
  let output = String(text || '');
  if (secret && typeof secret === 'string' && secret.trim()) {
    output = output.split(secret).join('[REDACTED]');
  }
  return output.slice(0, 240);
}

/**
 * Runs async worker tasks across `items` with at most `limit` concurrent executions,
 * preserving result array order matching `items`.
 */
export async function runWithConcurrencyLimit(items, limit, worker) {
  const safeLimit = Math.max(1, Math.trunc(limit || 1));
  const results = new Array(items.length);
  let cursor = 0;

  async function runNext() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = [];
  const count = Math.min(safeLimit, items.length);
  for (let i = 0; i < count; i += 1) {
    workers.push(runNext());
  }
  await Promise.all(workers);
  return results;
}

function splitMarkdownBlocksWithOffsets(markdown) {
  const blocks = [];
  const separatorRegex = /\r?\n[ \t]*\r?\n+/g;
  let lastIndex = 0;
  let match;

  while ((match = separatorRegex.exec(markdown)) !== null) {
    const rawSlice = markdown.slice(lastIndex, match.index);
    pushTrimmedBlock(blocks, markdown, lastIndex, match.index, rawSlice);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < markdown.length) {
    const rawSlice = markdown.slice(lastIndex);
    pushTrimmedBlock(blocks, markdown, lastIndex, markdown.length, rawSlice);
  }

  // If a page uses single-newline separation inside one giant block, break that block into line chunks
  const expanded = [];
  for (const blk of blocks) {
    if (blk.end - blk.start <= MAX_EXCERPT_CHARS * 1.4) {
      expanded.push(blk);
      continue;
    }
    const lineSep = /\r?\n/g;
    const subText = markdown.slice(blk.start, blk.end);
    let subLast = 0;
    let lMatch;
    while ((lMatch = lineSep.exec(subText)) !== null) {
      pushTrimmedBlock(
        expanded,
        markdown,
        blk.start + subLast,
        blk.start + lMatch.index,
        subText.slice(subLast, lMatch.index)
      );
      subLast = lMatch.index + lMatch[0].length;
    }
    if (subLast < subText.length) {
      pushTrimmedBlock(
        expanded,
        markdown,
        blk.start + subLast,
        blk.end,
        subText.slice(subLast)
      );
    }
  }

  return expanded;
}

function pushTrimmedBlock(list, fullText, start, end, rawSlice) {
  const leadingWs = rawSlice.match(/^\s*/)?.[0]?.length || 0;
  const trailingWs = rawSlice.match(/\s*$/)?.[0]?.length || 0;
  const s = start + leadingWs;
  const e = end - trailingWs;
  if (e > s) {
    list.push({
      start: s,
      end: e,
      text: fullText.slice(s, e),
    });
  }
}

function stripMarkdownSyntaxForScoring(text) {
  return String(text || '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[#>*`|_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripMarkdownLinksCompletely(text) {
  return String(text || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[[^\]]+\]\([^)]*\)/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[#>*`|_~[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function scoreBlock(blockText, keywords) {
  const plainText = stripMarkdownSyntaxForScoring(blockText);
  if (plainText.length < 35) {
    return { score: 0, matchedCount: 0, plainText };
  }

  // Reject pure navigation/header/footer link bars even if a menu link label contains a keyword.
  const rawLinkCount = (blockText.match(/\[[^\]]+\]\([^)]*\)/g) || []).length;
  const nonLinkProse = stripMarkdownLinksCompletely(blockText);
  if (
    rawLinkCount >= 2 &&
    (nonLinkProse.length < 50 || nonLinkProse.length / Math.max(plainText.length, 1) < 0.45)
  ) {
    return { score: 0, matchedCount: 0, plainText };
  }

  const scoringCorpus = nonLinkProse.length >= 35 ? nonLinkProse : plainText;
  const lower = scoringCorpus.toLowerCase();
  let matchedCount = 0;
  let score = 0;

  for (const kw of keywords || []) {
    const cleanKw = String(kw || '').trim().toLowerCase();
    if (!cleanKw) continue;
    const pattern = new RegExp(`\\b${escapeRegExp(cleanKw)}\\b`, 'gi');
    const hits = lower.match(pattern);
    if (hits && hits.length > 0) {
      matchedCount += 1;
      const phraseBoost = cleanKw.includes(' ') ? 3 : 1.5;
      score += phraseBoost + Math.min(hits.length - 1, 2) * 0.5;
    }
  }

  if (matchedCount === 0) {
    return { score: 0, matchedCount: 0, plainText };
  }

  if (nonLinkProse.length >= 90) {
    score += 1;
  }

  return { score, matchedCount, plainText };
}

function sliceWithinLimit(markdown, start, rawEnd, maxChars = MAX_EXCERPT_CHARS) {
  const boundedEnd = Math.min(rawEnd, start + maxChars);
  let slice = markdown.slice(start, boundedEnd);

  if (rawEnd > boundedEnd) {
    const lastPeriod = Math.max(
      slice.lastIndexOf('. '),
      slice.lastIndexOf('.\n'),
      slice.lastIndexOf('\n')
    );
    if (lastPeriod > maxChars * 0.45) {
      slice = slice.slice(0, lastPeriod + 1);
    } else {
      const lastSpace = slice.lastIndexOf(' ');
      if (lastSpace > maxChars * 0.6) {
        slice = slice.slice(0, lastSpace);
      }
    }
  }

  return slice.trim();
}

/**
 * Deterministically selects a verbatim substring from `markdownContent` matching
 * topic-specific keywords. Never falls back to arbitrary page slicing.
 */
export function extractRelevantPassage(markdownContent, sourceConfig, pageTitle = '') {
  if (typeof markdownContent !== 'string') {
    return {
      ok: false,
      status: 'no_relevant_passage',
      reason: 'Missing markdown content from scraped page.',
      excerpt: '',
    };
  }

  const strippedOverall = stripMarkdownSyntaxForScoring(markdownContent);
  if (strippedOverall.length < MIN_MARKDOWN_CHARS) {
    return {
      ok: false,
      status: 'no_relevant_passage',
      reason: 'Retrieved content too short (possible JS-rendered shell or empty page).',
      excerpt: '',
    };
  }

  if (sourceConfig?.requiredPagePattern) {
    const checkCorpus = `${pageTitle || ''}\n${markdownContent}`;
    if (!sourceConfig.requiredPagePattern.test(checkCorpus)) {
      return {
        ok: false,
        status: 'unavailable',
        reason: 'Fetched page content did not verify against expected statute markers.',
        excerpt: '',
      };
    }
  }

  const blocks = splitMarkdownBlocksWithOffsets(markdownContent);
  if (blocks.length === 0) {
    return {
      ok: false,
      status: 'no_relevant_passage',
      reason: 'No text blocks extracted from markdown content.',
      excerpt: '',
    };
  }

  const scored = blocks.map((blk, idx) => ({
    idx,
    ...blk,
    ...scoreBlock(blk.text, sourceConfig?.keywords || []),
  }));

  let best = null;
  for (const item of scored) {
    if (
      item.matchedCount >= (sourceConfig?.minMatches || 1) &&
      (!best || item.score > best.score)
    ) {
      best = item;
    }
  }

  if (!best || best.score <= 0) {
    return {
      ok: false,
      status: 'no_relevant_passage',
      reason: 'No topic-specific keywords matched in retrieved page.',
      excerpt: '',
    };
  }

  const startOffset = best.start;
  let endOffset = best.end;

  for (let j = best.idx + 1; j < scored.length; j += 1) {
    const candidate = scored[j];
    if (candidate.end - startOffset > MAX_EXCERPT_CHARS) {
      break;
    }
    if (candidate.matchedCount > 0 || (endOffset - startOffset < 420 && candidate.plainText.length >= 45)) {
      endOffset = candidate.end;
    } else {
      break;
    }
  }

  const excerpt = sliceWithinLimit(markdownContent, startOffset, endOffset, MAX_EXCERPT_CHARS);
  if (!excerpt || !markdownContent.includes(excerpt)) {
    return {
      ok: false,
      status: 'no_relevant_passage',
      reason: 'Matched content could not be isolated as a verbatim passage.',
      excerpt: '',
    };
  }

  return {
    ok: true,
    status: 'live',
    reason: null,
    excerpt,
  };
}

function collectReturnedUrls(payload) {
  const candidates = [
    payload?.url,
    payload?.final_url,
    payload?.redirect_url,
    payload?.result?.url,
    payload?.result?.final_url,
    payload?.result?.redirect_url,
    payload?.result?.page_metadata?.url,
    payload?.result?.page_metadata?.final_url,
    payload?.result?.page_metadata?.redirect_url,
  ];
  return candidates.filter((u) => typeof u === 'string' && u.trim().length > 0);
}

export function createOfficialGuidanceService({
  envConfig = {},
  fetchImpl = globalThis.fetch,
  sources = GUIDANCE_SOURCES,
  allowedDomains = ALLOWED_OFFICIAL_DOMAINS,
  timeoutMs = OLOSTEP_TIMEOUT_MS,
  retryDelayMs = TIMEOUT_RETRY_DELAY_MS,
  waitBeforeScrapingMs = WAIT_BEFORE_SCRAPING_MS,
  successTtlMs = SUCCESS_CACHE_TTL_MS,
  failureTtlMs = FAILURE_CACHE_TTL_MS,
  concurrency = MAX_GUIDANCE_CONCURRENCY,
  nowFn = () => Date.now(),
  logger = console,
} = {}) {
  const cache = new Map();
  const safeFailureTtlMs = Math.min(
    Math.max(0, Number(failureTtlMs) || 0),
    MAX_FAILURE_CACHE_TTL_MS
  );
  const safeSuccessTtlMs = Math.max(0, Number(successTtlMs) || SUCCESS_CACHE_TTL_MS);

  const sourceMap = new Map((sources || []).map((s) => [s.topicId, s]));

  function readFromCache(urlKey, nowMs) {
    const entry = cache.get(urlKey);
    if (!entry) return null;
    if (nowMs >= entry.expiresAt) {
      cache.delete(urlKey);
      return null;
    }
    if (entry.item.status === 'live') {
      return {
        ...entry.item,
        status: 'cached',
      };
    }
    return { ...entry.item };
  }

  function writeToCache(urlKey, item, nowMs) {
    const ttl = item.status === 'live' ? safeSuccessTtlMs : safeFailureTtlMs;
    if (ttl <= 0) return;
    cache.set(urlKey, {
      expiresAt: nowMs + ttl,
      item: { ...item },
    });
  }

  async function fetchSingleSource(source) {
    const nowMs = nowFn();
    const retrievedAt = new Date(nowMs).toISOString();

    if (!isAllowedOfficialUrl(source.sourceUrl, allowedDomains)) {
      const rejected = {
        topicId: source.topicId,
        sourceTitle: source.sourceTitle,
        sourceUrl: source.sourceUrl,
        retrievedAt,
        excerpt: '',
        status: 'unavailable',
        message: UNAVAILABLE_GUIDANCE_MESSAGE,
        reason: 'Source URL rejected by *.gov.in / *.nic.in whitelist.',
      };
      writeToCache(source.sourceUrl, rejected, nowMs);
      return rejected;
    }

    const cached = readFromCache(source.sourceUrl, nowMs);
    if (cached) {
      return cached;
    }

    const apiKey = String(envConfig?.olostepApiKey || '').trim();
    if (!apiKey) {
      // Do not cache missing-key state so adding a key takes effect immediately.
      return {
        topicId: source.topicId,
        sourceTitle: source.sourceTitle,
        sourceUrl: source.sourceUrl,
        retrievedAt,
        excerpt: '',
        status: 'unavailable',
        message: UNAVAILABLE_GUIDANCE_MESSAGE,
        reason: 'OLOSTEP_API_KEY is not configured.',
      };
    }

    if (typeof fetchImpl !== 'function') {
      const noFetch = {
        topicId: source.topicId,
        sourceTitle: source.sourceTitle,
        sourceUrl: source.sourceUrl,
        retrievedAt,
        excerpt: '',
        status: 'unavailable',
        message: UNAVAILABLE_GUIDANCE_MESSAGE,
        reason: 'Fetch implementation unavailable.',
      };
      writeToCache(source.sourceUrl, noFetch, nowMs);
      return noFetch;
    }

    async function attemptOlostepScrape(attemptRetrievedAt) {
      const controller = new AbortController();
      let timedOut = false;
      const timerId =
        timeoutMs > 0
          ? setTimeout(() => {
              timedOut = true;
              controller.abort();
            }, timeoutMs)
          : null;

      const requestBody = {
        url_to_scrape: source.sourceUrl,
        formats: ['markdown'],
      };
      if (
        typeof waitBeforeScrapingMs === 'number' &&
        waitBeforeScrapingMs > 0 &&
        waitBeforeScrapingMs <= 3000
      ) {
        requestBody.wait_before_scraping = waitBeforeScrapingMs;
      }

      try {
        const response = await fetchImpl(OLOSTEP_SCRAPES_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });

        if (!response || !response.ok) {
          return {
            timedOut: false,
            item: {
              topicId: source.topicId,
              sourceTitle: source.sourceTitle,
              sourceUrl: source.sourceUrl,
              retrievedAt: attemptRetrievedAt,
              excerpt: '',
              status: 'unavailable',
              message: UNAVAILABLE_GUIDANCE_MESSAGE,
              reason: `Olostep returned HTTP ${response?.status || 'error'}.`,
            },
          };
        }

        let payload;
        try {
          payload = await response.json();
        } catch {
          return {
            timedOut: false,
            item: {
              topicId: source.topicId,
              sourceTitle: source.sourceTitle,
              sourceUrl: source.sourceUrl,
              retrievedAt: attemptRetrievedAt,
              excerpt: '',
              status: 'unavailable',
              message: UNAVAILABLE_GUIDANCE_MESSAGE,
              reason: 'Malformed JSON received from Olostep.',
            },
          };
        }

        const returnedUrls = collectReturnedUrls(payload);
        const badRedirect = returnedUrls.find(
          (u) => !isAllowedOfficialUrl(u, allowedDomains)
        );
        if (badRedirect) {
          logger?.warn?.('[guidance] Rejected non-whitelisted resolved/redirect URL.');
          return {
            timedOut: false,
            item: {
              topicId: source.topicId,
              sourceTitle: source.sourceTitle,
              sourceUrl: source.sourceUrl,
              retrievedAt: attemptRetrievedAt,
              excerpt: '',
              status: 'unavailable',
              message: UNAVAILABLE_GUIDANCE_MESSAGE,
              reason: 'Redirected outside whitelisted .gov.in / .nic.in domains.',
            },
          };
        }

        const targetStatus = payload?.result?.page_metadata?.status_code;
        if (typeof targetStatus === 'number' && targetStatus >= 400) {
          return {
            timedOut: false,
            item: {
              topicId: source.topicId,
              sourceTitle: source.sourceTitle,
              sourceUrl: source.sourceUrl,
              retrievedAt: attemptRetrievedAt,
              excerpt: '',
              status: 'unavailable',
              message: UNAVAILABLE_GUIDANCE_MESSAGE,
              reason: `Official source responded with HTTP ${targetStatus}.`,
            },
          };
        }

        const pageTitle = String(payload?.result?.page_metadata?.title || '').trim();
        const markdownContent = payload?.result?.markdown_content;
        const extraction = extractRelevantPassage(markdownContent, source, pageTitle);

        return {
          timedOut: false,
          item: {
            topicId: source.topicId,
            sourceTitle: source.sourceTitle,
            sourceUrl: source.sourceUrl,
            retrievedAt: attemptRetrievedAt,
            excerpt: extraction.ok ? extraction.excerpt : '',
            status: extraction.status,
            message: extraction.ok
              ? null
              : extraction.status === 'no_relevant_passage'
                ? NO_PASSAGE_GUIDANCE_MESSAGE
                : UNAVAILABLE_GUIDANCE_MESSAGE,
            reason: extraction.reason,
          },
        };
      } catch (err) {
        const isTimeout = timedOut || err?.name === 'AbortError';
        const safeReason = isTimeout
          ? `Olostep scrape timed out after ${timeoutMs} ms.`
          : redactSecret(err?.message || 'Upstream request failed.', apiKey);

        logger?.warn?.(
          `[guidance] Failed fetching topic "${source.topicId}": ${safeReason}`
        );

        return {
          timedOut: isTimeout,
          item: {
            topicId: source.topicId,
            sourceTitle: source.sourceTitle,
            sourceUrl: source.sourceUrl,
            retrievedAt: attemptRetrievedAt,
            excerpt: '',
            status: 'unavailable',
            message: UNAVAILABLE_GUIDANCE_MESSAGE,
            reason: safeReason,
          },
        };
      } finally {
        if (timerId !== null) {
          clearTimeout(timerId);
        }
      }
    }

    let attempt = 0;
    let outcome = await attemptOlostepScrape(retrievedAt);

    if (outcome.timedOut && attempt < MAX_TIMEOUT_RETRIES) {
      attempt += 1;
      const delayMs = Math.max(0, Number(retryDelayMs) || 0);
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      const retryRetrievedAt = new Date(nowFn()).toISOString();
      outcome = await attemptOlostepScrape(retryRetrievedAt);
      if (outcome.timedOut && outcome.item) {
        outcome.item.reason = `Olostep scrape timed out after ${timeoutMs} ms (retried once).`;
      }
    }

    writeToCache(source.sourceUrl, outcome.item, nowFn());
    return outcome.item;
  }

  function validateTopicIds(requestedTopics) {
    if (!requestedTopics || requestedTopics.length === 0) {
      return { valid: true, topicIds: [...DEFAULT_TOPIC_IDS.filter((id) => sourceMap.has(id))] };
    }

    const cleaned = [];
    const seen = new Set();
    for (const raw of requestedTopics) {
      const id = String(raw || '').trim();
      if (!id || !sourceMap.has(id)) {
        return { valid: false, invalidTopic: id || '(empty)' };
      }
      if (!seen.has(id)) {
        seen.add(id);
        cleaned.push(id);
      }
    }
    return { valid: true, topicIds: cleaned };
  }

  async function fetchGuidanceForTopics(topicIds) {
    const selectedSources = topicIds
      .map((id) => sourceMap.get(id))
      .filter(Boolean);

    const items = await runWithConcurrencyLimit(
      selectedSources,
      concurrency,
      fetchSingleSource
    );

    const primaryRich =
      items.find((i) => (i.status === 'live' || i.status === 'cached') && i.excerpt) ||
      items.find((i) => i.status === 'no_relevant_passage') ||
      items[0] ||
      null;

    return {
      status: 'ok',
      disclaimer: GUIDANCE_DISCLAIMER,
      retrievedAt: new Date(nowFn()).toISOString(),
      items,
      sourceTitle: primaryRich?.sourceTitle || '',
      sourceUrl: primaryRich?.sourceUrl || '',
      excerpt: primaryRich?.excerpt || '',
      primaryStatus: primaryRich?.status || 'unavailable',
    };
  }

  return {
    validateTopicIds,
    fetchGuidanceForTopics,
    getCacheSize: () => cache.size,
    getCacheTtlBounds: () => ({
      successTtlMs: safeSuccessTtlMs,
      failureTtlMs: safeFailureTtlMs,
      maxFailureTtlMs: MAX_FAILURE_CACHE_TTL_MS,
    }),
  };
}
