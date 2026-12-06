export const ALLOWED_OFFICIAL_DOMAINS = ['gov.in', 'nic.in'];

/**
 * Validates that a URL uses HTTPS and belongs strictly to a whitelisted official domain
 * (*.gov.in or *.nic.in by default), rejecting credentials, IPs, and non-gov suffixes.
 */
export function isAllowedOfficialUrl(
  rawUrl,
  allowedDomains = ALLOWED_OFFICIAL_DOMAINS
) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return false;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || /^[\d.]+$/.test(host) || host.includes(':')) {
    return false;
  }

  return allowedDomains.some((domain) => {
    const normalized = String(domain || '')
      .toLowerCase()
      .replace(/^\.+/, '');
    if (!normalized) return false;
    return host === normalized || host.endsWith(`.${normalized}`);
  });
}

/**
 * Approved official government procedural sources in priority order:
 * 1. odr.msme.gov.in
 * 2. samadhaan.msme.gov.in
 * 3. indiacode.nic.in (MSMED Act, 2006)
 * 4. udyamregistration.gov.in
 */
export const GUIDANCE_SOURCES = [
  {
    topicId: 'msme_odr',
    sourceTitle: 'MSME Online Dispute Resolution (ODR) Portal',
    sourceUrl: 'https://odr.msme.gov.in/',
    keywords: [
      'delayed payment',
      'delayed payments',
      '45 days',
      '15 days',
      'MSEFC',
      'Facilitation Council',
      'interest',
      'dispute',
      'conciliation',
      'arbitration',
      'MSMED',
      'Samadhaan',
      'micro and small',
      'ODR',
    ],
    minMatches: 1,
    requiredPagePattern: null,
  },
  {
    topicId: 'samadhaan_portal',
    sourceTitle: 'MSME Samadhaan — Delayed Payment Monitoring System',
    sourceUrl: 'https://samadhaan.msme.gov.in/MyMsme/MSEFC/MSEFC_Welcome.aspx',
    keywords: [
      'delayed payment',
      'delayed payments',
      '45 days',
      '15 days',
      'MSEFC',
      'Facilitation Council',
      'interest',
      'dispute',
      'MSMED',
      'Samadhaan',
      'micro and small',
      'buyer',
    ],
    minMatches: 1,
    requiredPagePattern: null,
  },
  {
    topicId: 'msmed_act',
    sourceTitle: 'MSMED Act, 2006 (India Code Repository)',
    sourceUrl: 'https://www.indiacode.nic.in/handle/123456789/12875',
    keywords: [
      'delayed payment',
      'delayed payments',
      '45 days',
      'forty-five days',
      'appointed day',
      'MSEFC',
      'Facilitation Council',
      'compound interest',
      'interest',
      'Section 15',
      'Section 16',
      'Section 18',
      'Chapter V',
      'MSMED',
    ],
    minMatches: 1,
    // Ensure India Code handle actually resolves to MSMED Act, 2006 rather than an unrelated Act.
    requiredPagePattern:
      /Micro,\s*Small\s+and\s+Medium\s+Enterprises\s+Development|MSMED\s+Act|Act\s+(?:No\.?\s*)?27\s+of\s+2006/i,
  },
  {
    topicId: 'udyam_registration',
    sourceTitle: 'Udyam Registration Portal (Ministry of MSME)',
    sourceUrl: 'https://udyamregistration.gov.in/',
    keywords: [
      'delayed payment',
      'delayed payments',
      '45 days',
      '15 days',
      'MSEFC',
      'Facilitation Council',
      'interest',
      'dispute',
      'MSMED',
    ],
    minMatches: 1,
    requiredPagePattern: null,
  },
];

export const DEFAULT_TOPIC_IDS = GUIDANCE_SOURCES.map((s) => s.topicId);
