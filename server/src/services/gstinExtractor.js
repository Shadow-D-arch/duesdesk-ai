import {
  GSTIN_FORMAT_RE,
  sanitizeDisplayFileName,
  VALID_GST_STATE_CODES,
} from '../../../shared/schemas/inputValidation.js';

const GSTIN_TOKEN_GLOBAL_RE =
  /\b([0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z])\b/g;

const BUYER_PRIMARY_CUE_RE =
  /\b(?:buyer(?:'s)?|bill(?:ed)?\s*to|purchaser(?:'s)?|customer(?:'s)?|recipient(?:'s)?|client(?:'s)?)\b/gi;
const BUYER_SECONDARY_CUE_RE =
  /\b(?:ship(?:ped)?\s*to|deliver(?:y|ed)?\s*to|consignee(?:'s)?)\b/gi;
const BUYER_ANY_CUE_RE =
  /\b(?:buyer(?:'s)?|bill(?:ed)?\s*to|ship(?:ped)?\s*to|deliver(?:y|ed)?\s*to|purchaser(?:'s)?|customer(?:'s)?|recipient(?:'s)?|consignee(?:'s)?|client(?:'s)?)\b/i;

const SUPPLIER_CUE_RE =
  /\b(?:supplier(?:'s)?|seller(?:'s)?|sold\s+by|billed\s+by|vendor(?:'s)?|issuer(?:'s)?|issued\s+by|consignor(?:'s)?|our\s+gstin|company(?:'s)?\s+gstin)\b|(?:^|[|;,]\s*)from\s*[:\-]/gi;

const THIRD_PARTY_CUE_RE =
  /\b(?:transporter|transport|carrier|courier|logistics|broker|agent|delivery\s+partner|cha|bank)\b/gi;

const SECTION_RESET_RE =
  /^\s*(?:particulars|description\s+of\s+goods|item\s+details|hsn\s*\/?\s*sac|sub\s*total|grand\s+total|invoice\s+total|total\s+amount|bank\s+details|terms\s+and\s+conditions|declaration)\b/i;

function normalizeCandidateGstin(raw) {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  if (!GSTIN_FORMAT_RE.test(upper)) return null;
  if (!VALID_GST_STATE_CODES.has(upper.slice(0, 2))) return null;
  return upper;
}

function findLastRegexMatchEnd(text, regex) {
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  let lastIndex = -1;
  let m;
  while ((m = re.exec(text)) !== null) {
    lastIndex = m.index;
  }
  return lastIndex;
}

function resolveClosestInlineRole(prefixText) {
  if (!prefixText) return null;
  const supplierPos = findLastRegexMatchEnd(prefixText, SUPPLIER_CUE_RE);
  const buyerPrimaryPos = findLastRegexMatchEnd(prefixText, BUYER_PRIMARY_CUE_RE);
  const buyerSecondaryPos = findLastRegexMatchEnd(prefixText, BUYER_SECONDARY_CUE_RE);
  const thirdPartyPos = findLastRegexMatchEnd(prefixText, THIRD_PARTY_CUE_RE);

  const candidates = [
    { role: 'supplier', pos: supplierPos },
    { role: 'buyer_primary', pos: buyerPrimaryPos },
    { role: 'buyer_secondary', pos: buyerSecondaryPos },
    { role: 'third_party', pos: thirdPartyPos },
  ].filter((c) => c.pos !== -1);

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.pos - a.pos);
  return candidates[0].role;
}

function resolveTrailingInlineRole(suffixText) {
  if (!suffixText) return null;
  const trimmed = suffixText.slice(0, 35);
  // Stop at delimiter separating the next labeled column
  const segment = trimmed.split(/[|;\n]/)[0];
  if (findLastRegexMatchEnd(segment, THIRD_PARTY_CUE_RE) !== -1) {
    return 'third_party';
  }
  const hasSup = findLastRegexMatchEnd(segment, SUPPLIER_CUE_RE) !== -1;
  const hasBuyPrim = findLastRegexMatchEnd(segment, BUYER_PRIMARY_CUE_RE) !== -1;
  const hasBuySec = findLastRegexMatchEnd(segment, BUYER_SECONDARY_CUE_RE) !== -1;
  if (hasSup && !hasBuyPrim && !hasBuySec) return 'supplier';
  if (hasBuyPrim && !hasSup) return 'buyer_primary';
  if (hasBuySec && !hasSup) return 'buyer_secondary';
  return null;
}

export function extractGstinsFromFields(fields = []) {
  const supplierSet = new Set();
  const buyerPrimarySet = new Set();
  const buyerSecondarySet = new Set();

  for (const f of fields || []) {
    const key = String(f?.key || '').toLowerCase();
    const label = String(f?.label || '').toLowerCase();
    const meta = `${key} ${label}`;
    const rawVal = typeof f?.value === 'string' ? f.value : '';
    if (!rawVal) continue;
    if (!/gstin|gst\s*(?:no|number|id)/i.test(meta)) continue;

    const match = rawVal.toUpperCase().match(/[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]/);
    const gstin = match ? normalizeCandidateGstin(match[0]) : null;
    if (!gstin) continue;

    if (findLastRegexMatchEnd(meta, THIRD_PARTY_CUE_RE) !== -1) {
      continue;
    }

    const hasSup = findLastRegexMatchEnd(meta, SUPPLIER_CUE_RE) !== -1;
    const hasBuyPrim = findLastRegexMatchEnd(meta, BUYER_PRIMARY_CUE_RE) !== -1;
    const hasBuySec = findLastRegexMatchEnd(meta, BUYER_SECONDARY_CUE_RE) !== -1;

    // Require an unambiguous party role in field key/label; never invent Supplier on unlabeled fields
    if (hasSup && !hasBuyPrim && !hasBuySec) {
      supplierSet.add(gstin);
    } else if (hasBuyPrim && !hasSup) {
      buyerPrimarySet.add(gstin);
    } else if (hasBuySec && !hasSup) {
      buyerSecondarySet.add(gstin);
    }
  }

  const supplierGstin = supplierSet.size === 1 ? [...supplierSet][0] : null;
  let buyerGstin = null;
  if (buyerPrimarySet.size === 1) {
    buyerGstin = [...buyerPrimarySet][0];
  } else if (buyerPrimarySet.size === 0 && buyerSecondarySet.size === 1) {
    buyerGstin = [...buyerSecondarySet][0];
  }

  return { supplierGstin, buyerGstin };
}

/**
 * Conservatively extracts Supplier and Buyer GSTINs from invoice text.
 * Never assigns an unlabeled GSTIN when evidence is missing or ambiguous,
 * ignores third-party (transporter/bank) GSTINs, and refuses conflicting roles.
 */
export function extractInvoiceGstinsFromText(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { supplierGstin: null, buyerGstin: null };
  }

  const lines = rawText.split(/\r?\n/);
  const supplierSet = new Set();
  const buyerPrimarySet = new Set();
  const buyerSecondarySet = new Set();

  // activeSection: 'supplier' | 'buyer_primary' | 'buyer_secondary' | 'third_party' | 'ambiguous' | null
  let activeSection = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const hasTokenOnLine = new RegExp(GSTIN_TOKEN_GLOBAL_RE.source).test(line);

    if (!hasTokenOnLine) {
      if (SECTION_RESET_RE.test(line)) {
        activeSection = null;
        continue;
      }

      const hasBuyerCue = BUYER_ANY_CUE_RE.test(line);
      const hasSupplierCue = findLastRegexMatchEnd(line, SUPPLIER_CUE_RE) !== -1;
      const hasThirdPartyCue = findLastRegexMatchEnd(line, THIRD_PARTY_CUE_RE) !== -1;

      if (hasBuyerCue && hasSupplierCue) {
        activeSection = 'ambiguous';
      } else if (hasThirdPartyCue && !hasBuyerCue && !hasSupplierCue) {
        activeSection = 'third_party';
      } else if (hasBuyerCue && !hasSupplierCue) {
        const isPrimary = findLastRegexMatchEnd(line, BUYER_PRIMARY_CUE_RE) !== -1;
        activeSection = isPrimary ? 'buyer_primary' : 'buyer_secondary';
      } else if (hasSupplierCue && !hasBuyerCue) {
        activeSection = 'supplier';
      }
      continue;
    }

    let prevMatchEnd = 0;
    let match;
    GSTIN_TOKEN_GLOBAL_RE.lastIndex = 0;

    while ((match = GSTIN_TOKEN_GLOBAL_RE.exec(line)) !== null) {
      const tokenStart = match.index;
      const tokenEnd = tokenStart + match[0].length;
      const gstin = normalizeCandidateGstin(match[1]);
      const rawPrefix = line.slice(prevMatchEnd, tokenStart);
      const sepMatch = rawPrefix.match(/^.*([|;])/);
      const localPrefix = sepMatch ? rawPrefix.slice(rawPrefix.lastIndexOf(sepMatch[1]) + 1) : rawPrefix;
      const suffixText = line.slice(tokenEnd);
      prevMatchEnd = tokenEnd;

      if (!gstin) continue;

      let role = resolveClosestInlineRole(localPrefix);
      if (!role) {
        role = resolveTrailingInlineRole(suffixText);
      }
      if (!role && activeSection && activeSection !== 'ambiguous') {
        role = activeSection;
      }

      if (role === 'third_party' || !role) {
        continue;
      }
      if (role === 'supplier') {
        supplierSet.add(gstin);
      } else if (role === 'buyer_primary') {
        buyerPrimarySet.add(gstin);
      } else if (role === 'buyer_secondary') {
        buyerSecondarySet.add(gstin);
      }
    }
  }

  const supplierGstin = supplierSet.size === 1 ? [...supplierSet][0] : null;
  let buyerGstin = null;
  if (buyerPrimarySet.size === 1) {
    buyerGstin = [...buyerPrimarySet][0];
  } else if (buyerPrimarySet.size === 0 && buyerSecondarySet.size === 1) {
    buyerGstin = [...buyerSecondarySet][0];
  }

  return { supplierGstin, buyerGstin };
}

export async function enrichExtractedDocumentsWithGstins({
  documents = [],
  files = [],
  extractTextFn,
}) {
  if (!Array.isArray(documents) || documents.length === 0) {
    return documents;
  }

  const fileByName = new Map();
  for (const f of files || []) {
    const safe = sanitizeDisplayFileName(f?.originalname);
    if (safe && f?.buffer && !fileByName.has(safe)) {
      fileByName.set(safe, f.buffer);
    }
  }

  return Promise.all(
    documents.map(async (doc) => {
      if (
        !doc ||
        doc.mappedType !== 'invoice' ||
        (doc.status !== 'extracted' && doc.status !== 'needs_review')
      ) {
        return doc;
      }

      const fromFields = extractGstinsFromFields(doc.fields || []);
      let supplierGstin = fromFields.supplierGstin;
      let buyerGstin = fromFields.buyerGstin;

      if ((!supplierGstin || !buyerGstin) && typeof extractTextFn === 'function') {
        const buffer = fileByName.get(sanitizeDisplayFileName(doc.fileName));
        if (buffer) {
          try {
            const textResult = await extractTextFn(buffer);
            const rawText = (textResult?.pages || []).map((p) => p.text || '').join('\n');
            const fromText = extractInvoiceGstinsFromText(rawText);
            if (!supplierGstin && fromText.supplierGstin) {
              supplierGstin = fromText.supplierGstin;
            }
            if (!buyerGstin && fromText.buyerGstin) {
              buyerGstin = fromText.buyerGstin;
            }
          } catch {
            // Non-blocking: ignore GSTIN scan errors on already-extracted documents
          }
        }
      }

      return {
        ...doc,
        extractedSupplierGstin: supplierGstin || doc.extractedSupplierGstin || null,
        extractedBuyerGstin: buyerGstin || doc.extractedBuyerGstin || null,
      };
    })
  );
}
