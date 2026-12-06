import { request } from './apiClient.js';

export const OFFICIAL_GUIDANCE_DISCLAIMER = 'Informational, not legal advice';
export const UNAVAILABLE_GUIDANCE_MESSAGE =
  'Could not retrieve official guidance right now. Verify directly on the official source.';

export const CANDIDATE_OFFICIAL_SOURCES = [
  {
    topicId: 'msme_odr',
    sourceTitle: 'MSME Online Dispute Resolution (ODR) Portal',
    sourceUrl: 'https://odr.msme.gov.in/',
  },
  {
    topicId: 'samadhaan_portal',
    sourceTitle: 'MSME Samadhaan — Delayed Payment Monitoring System',
    sourceUrl: 'https://samadhaan.msme.gov.in/MyMsme/MSEFC/MSEFC_Welcome.aspx',
  },
  {
    topicId: 'msmed_act',
    sourceTitle: 'MSMED Act, 2006 (India Code Repository)',
    sourceUrl: 'https://www.indiacode.nic.in/handle/123456789/12875',
  },
  {
    topicId: 'udyam_registration',
    sourceTitle: 'Udyam Registration Portal (Ministry of MSME)',
    sourceUrl: 'https://udyamregistration.gov.in/',
  },
];

export const DEFAULT_GUIDANCE_TOPICS = CANDIDATE_OFFICIAL_SOURCES.map(
  (s) => s.topicId
);

async function runWithConcurrency(items, limit, worker) {
  const safeLimit = Math.max(1, Math.trunc(limit || 1));
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const count = Math.min(safeLimit, items.length);
  await Promise.all(Array.from({ length: count }, () => next()));
  return results;
}

function buildFallbackUnavailableItem(topicId, retrievedAt) {
  const meta = CANDIDATE_OFFICIAL_SOURCES.find((s) => s.topicId === topicId) || {
    topicId,
    sourceTitle: topicId,
    sourceUrl: 'https://odr.msme.gov.in/',
  };
  return {
    topicId: meta.topicId,
    sourceTitle: meta.sourceTitle,
    sourceUrl: meta.sourceUrl,
    retrievedAt,
    excerpt: '',
    status: 'unavailable',
    message: UNAVAILABLE_GUIDANCE_MESSAGE,
    reason: 'Backend guidance service unreachable.',
  };
}

/**
 * Fetches procedural guidance per source with concurrency 2 so UI can show
 * real-time per-source progress (e.g. "Fetching 2 of 4..."). Never runs
 * automatically on render and never handles secrets on the client.
 */
export async function fetchOfficialGuidance({
  topics = DEFAULT_GUIDANCE_TOPICS,
  signal,
  timeoutMs = 100000,
  concurrency = 2,
  onProgress,
} = {}) {
  const topicList = Array.isArray(topics) && topics.length > 0 ? topics : DEFAULT_GUIDANCE_TOPICS;
  const total = topicList.length;
  let completed = 0;

  const emitProgress = (currentItem = null) => {
    const activeIndex = Math.min(completed + 1, total);
    onProgress?.({
      completed,
      total,
      activeIndex,
      label: `Fetching ${activeIndex} of ${total}...`,
      currentTopicId: currentItem?.topicId || null,
    });
  };

  emitProgress(null);

  const items = await runWithConcurrency(topicList, concurrency, async (topicId) => {
    let resolvedItem;
    try {
      const query = encodeURIComponent(topicId);
      const { data } = await request(`/guidance?topics=${query}`, {
        method: 'GET',
        signal,
        timeoutMs,
      });
      resolvedItem =
        (Array.isArray(data?.items) && data.items[0]) ||
        buildFallbackUnavailableItem(topicId, new Date().toISOString());
    } catch (err) {
      if (err?.name === 'AbortError' && signal?.aborted) {
        throw err;
      }
      resolvedItem = buildFallbackUnavailableItem(topicId, new Date().toISOString());
    }
    completed += 1;
    emitProgress(resolvedItem);
    return resolvedItem;
  });

  const primaryRich =
    items.find((i) => (i.status === 'live' || i.status === 'cached') && i.excerpt) ||
    items.find((i) => i.status === 'no_relevant_passage') ||
    items[0] ||
    null;

  return {
    status: primaryRich?.status || 'unavailable',
    sourceTitle: primaryRich?.sourceTitle || '',
    sourceUrl: primaryRich?.sourceUrl || '',
    retrievedAt: primaryRich?.retrievedAt || new Date().toISOString(),
    excerpt: primaryRich?.excerpt ?? '',
    message: primaryRich?.message || null,
    disclaimer: OFFICIAL_GUIDANCE_DISCLAIMER,
    items,
  };
}
