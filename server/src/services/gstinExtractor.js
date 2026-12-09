import { GSTIN_FORMAT_RE, sanitizeDisplayFileName } from '../../../shared/schemas/inputValidation.js';

const GSTIN_TOKEN_GLOBAL_RE =
  /\b([0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z])\b/g;

const BUYER_CUE_RE =
  /\b(?:buyer|bill\s*to|billed\s*to|ship\s*to|customer|recipient|consignee|purchaser|client)\b/i;
const SUPPLIER_CUE_RE =
  /\b(?:supplier|seller|vendor|issuer|consignor|from|our\s+gstin|tax\s+invoice)\b/i;

function normalizeCandidateGstin(raw) {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  return GSTIN_FORMAT_RE.test(upper) ? upper : null;
}

export function extractGstinsFromFields(fields = []) {
  let supplierGstin = null;
  let buyerGstin = null;

  for (const f of fields || []) {
    const key = String(f?.key || '').toLowerCase();
    const label = String(f?.label || '').toLowerCase();
    const rawVal = typeof f?.value === 'string' ? f.value : '';
    if (!rawVal) continue;
    if (!/gstin|gst\s*(?:no|number|id)/i.test(`${key} ${label}`)) continue;

    const match = rawVal.toUpperCase().match(/[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]/);
    const gstin = match ? normalizeCandidateGstin(match[0]) : null;
    if (!gstin) continue;

    if (BUYER_CUE_RE.test(`${key} ${label}`)) {
      if (!buyerGstin) buyerGstin = gstin;
    } else if (SUPPLIER_CUE_RE.test(`${key} ${label}`)) {
      if (!supplierGstin) supplierGstin = gstin;
    } else if (!supplierGstin) {
      supplierGstin = gstin;
    }
  }

  return { supplierGstin, buyerGstin };
}

/**
 * Extracts Supplier and Buyer GSTINs from invoice text without trusting filenames.
 * Uses local label proximity first ("Supplier GSTIN: ... | Buyer GSTIN: ..."),
 * then surrounding header block cues across adjacent lines.
 */
export function extractInvoiceGstinsFromText(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { supplierGstin: null, buyerGstin: null };
  }

  const lines = rawText.split(/\r?\n/);
  let supplierGstin = null;
  let buyerGstin = null;
  let sawBuyerSection = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (BUYER_CUE_RE.test(line)) {
      sawBuyerSection = true;
    }
    if (SUPPLIER_CUE_RE.test(line) && !BUYER_CUE_RE.test(line)) {
      sawBuyerSection = false;
    }

    const prevContext = [lines[i - 2] || '', lines[i - 1] || ''].join(' ');
    let match;
    GSTIN_TOKEN_GLOBAL_RE.lastIndex = 0;

    while ((match = GSTIN_TOKEN_GLOBAL_RE.exec(line)) !== null) {
      const gstin = normalizeCandidateGstin(match[1]);
      if (!gstin) continue;

      const immediatePrefix = line.slice(Math.max(0, match.index - 40), match.index);
      const nearbyHasBuyer = BUYER_CUE_RE.test(immediatePrefix);
      const nearbyHasSupplier = SUPPLIER_CUE_RE.test(immediatePrefix);

      let role = null;
      if (nearbyHasBuyer && !nearbyHasSupplier) {
        role = 'buyer';
      } else if (nearbyHasSupplier && !nearbyHasBuyer) {
        role = 'supplier';
      } else if (BUYER_CUE_RE.test(line) && !SUPPLIER_CUE_RE.test(line)) {
        role = 'buyer';
      } else if (SUPPLIER_CUE_RE.test(line) && !BUYER_CUE_RE.test(line)) {
        role = 'supplier';
      } else if (sawBuyerSection || (BUYER_CUE_RE.test(prevContext) && !SUPPLIER_CUE_RE.test(prevContext))) {
        role = 'buyer';
      } else if (SUPPLIER_CUE_RE.test(prevContext) || !buyerGstin) {
        role = 'supplier';
      }

      if (role === 'buyer' && !buyerGstin) {
        buyerGstin = gstin;
      } else if (role === 'supplier' && !supplierGstin) {
        supplierGstin = gstin;
      }
    }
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
