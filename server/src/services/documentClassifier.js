import {
  normalizeDocumentCategory,
  RELEVANCE_STATUSES,
  SUPPORTED_PAYMENT_RECOVERY_CATEGORIES,
} from '../../../shared/constants/documentRelevance.js';

const IRRELEVANT_SIGNAL_GROUPS = [
  {
    domain: 'academic marksheet / transcript',
    patterns: [
      /\b(?:mark\s*sheet|marksheet|statement\s+of\s+marks|grade\s+card|grade\s+sheet|academic\s+transcript)\b/i,
      /\b(?:cgpa|sgpa|gpa\b|grade\s+point|credits\s+earned)\b/i,
      /\b(?:roll\s*no\.?|roll\s+number|enrol(?:l)?ment\s*(?:no|number)|seat\s+no\.?)\b/i,
      /\b(?:semester\s*(?:i|ii|iii|iv|v|vi|vii|viii|\d)|subject\s+code|marks\s+obtained|maximum\s+marks|max\.?\s*marks)\b/i,
      /\b(?:university|college\s+of|polytechnic|institute\s+of\s+technology|board\s+of\s+(?:secondary|intermediate|higher)|examination\s+(?:result|controller))\b/i,
      /\b(?:b\.?tech|b\.?e\.?|b\.?sc|b\.?com|b\.?a\.?|m\.?tech|m\.?sc|mba\b|bachelor\s+of|master\s+of)\b/i,
      /\b(?:result\s*:\s*(?:pass|passed|fail|promoted)|first\s+class|distinction)\b/i,
    ],
  },
  {
    domain: 'resume / curriculum vitae',
    patterns: [
      /\b(?:curriculum\s+vitae|resume\b)\b/i,
      /\b(?:work\s+experience|career\s+objective|professional\s+summary|technical\s+skills)\b/i,
      /\b(?:education\s+qualification|extracurricular|languages\s+known|references\s+available)\b/i,
    ],
  },
  {
    domain: 'medical / clinical record',
    patterns: [
      /\b(?:pathology\s+report|laboratory\s+report|diagnostic\s+centre|clinical\s+summary)\b/i,
      /\b(?:hemoglobin|platelet|wbc|rbc|blood\s+group|patient\s+id|referring\s+doctor)\b/i,
      /\b(?:prescription|rx\s*:|dosage|tablet|capsule)\b/i,
    ],
  },
  {
    domain: 'personal travel / miscellaneous non-billing document',
    patterns: [
      /\b(?:boarding\s+pass|flight\s+itinerary|pnr\s+(?:number|status)|seat\s+assignment|departure\s+gate)\b/i,
      /\b(?:birth\s+certificate|driving\s+licen[cs]e|passport\s+application|voter\s+id)\b/i,
      /\b(?:syllabus|course\s+curriculum|class\s+timetable|recipe\s*:|ingredients\s*:|prep\s+time)\b/i,
    ],
  },
];

const PAYMENT_CATEGORY_PATTERNS = {
  invoice: [
    /\b(?:tax\s+invoice|gst\s+(?:tax\s+)?invoice|commercial\s+invoice|proforma\s+invoice)\b/i,
    /\b(?:invoice\s*(?:no|number|#)|inv[-/\s]\d+)\b/i,
    /\b(?:cgst|sgst|igst|hsn\b|sac\b|gstin|bill\s+to)\b/i,
  ],
  purchase_order: [
    /\b(?:purchase\s+order|p\.?o\.?\s*(?:no|number)|po[-/\s]\d+)\b/i,
    /\b(?:authorized\s+order|vendor\s+code|order\s+total|ship\s+to|deliver\s+by)\b/i,
  ],
  delivery_challan: [
    /\b(?:delivery\s+challan|challan\s*(?:no|number)|proof\s+of\s+delivery|\bpod\b)\b/i,
    /\b(?:lorry\s+receipt|l\.?r\.?\s*no|e-?way\s+bill|waybill|consignment|vehicle\s+no)\b/i,
    /\b(?:gate\s+verification|dispatched|received\s+(?:in\s+good|short)|accepted\s+delivery)\b/i,
  ],
  payment_proof: [
    /\b(?:payment\s+(?:proof|advice|receipt|confirmation)|remittance\s+advice)\b/i,
    /\b(?:utr\b|neft\b|rtgs\b|imps\b|upi\b|transaction\s+(?:id|ref|reference)|cheque\s*(?:no|number))\b/i,
    /\b(?:paid\s+amount|amount\s+credited|debited\s+from|bank\s+reference)\b/i,
  ],
  buyer_correspondence: [
    /\b(?:delayed\s+payment|pending\s+(?:payment|invoice)|payment\s+reminder|overdue|accounts\s+payable)\b/i,
    /\b(?:release\s+(?:the\s+)?payment|settlement\s+schedule|payment\s+status|follow-?up)\b/i,
    /\b(?:credit\s+note|debit\s+note|statement\s+of\s+account|ledger\s+confirmation)\b/i,
  ],
};

const GENERAL_MONETARY_PATTERNS = [
  /(?:₹|\bINR\b|\bRs\.?\s*[0-9])/i,
  /\b(?:total\s+(?:amount|value)|amount\s+due|balance\s+due|subtotal|due\s+date|payment\s+terms)\b/i,
];

function collectMatchingSnippets(redactedPages, regexes, maxItems = 3) {
  const hits = [];
  const seen = new Set();
  for (const pageEntry of redactedPages || []) {
    const lines = String(pageEntry.text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      if (regexes.some((rx) => rx.test(line))) {
        const key = line.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          hits.push(line.slice(0, 160));
          if (hits.length >= maxItems) return hits;
        }
      }
    }
  }
  return hits;
}

function collectVerifiedModelEvidence(modelSupportingEvidence, combinedRedactedText) {
  if (!Array.isArray(modelSupportingEvidence)) return [];
  const normFull = String(combinedRedactedText || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const out = [];
  for (const raw of modelSupportingEvidence) {
    const text = String(raw || '').trim();
    if (!text) continue;
    const normNeedle = text.replace(/\s+/g, ' ').trim().toLowerCase();
    if (normNeedle && normFull.includes(normNeedle)) {
      out.push(text.slice(0, 180));
    }
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * Classifies document relevance from extracted content + structured AI output BEFORE
 * evidence verification or financial extraction runs. Never classifies from filename.
 */
export function classifyDocumentRelevance({
  redactedPages = [],
  combinedRedactedText = '',
  modelOutput = null,
} = {}) {
  const text = String(combinedRedactedText || '').trim();

  if (!text) {
    return {
      document_type: 'uncertain',
      relevance_status: RELEVANCE_STATUSES.UNCERTAIN,
      confidence_score: 0,
      reason: 'Extracted document text is empty or unreadable; manual review required.',
      supporting_evidence: [],
    };
  }

  let bestIrrelevant = { count: 0, domain: null, patterns: [] };
  for (const group of IRRELEVANT_SIGNAL_GROUPS) {
    const matched = group.patterns.filter((rx) => rx.test(text));
    if (matched.length > bestIrrelevant.count) {
      bestIrrelevant = { count: matched.length, domain: group.domain, patterns: matched };
    }
  }

  const strongBillingMatches = [
    ...PAYMENT_CATEGORY_PATTERNS.invoice,
    ...PAYMENT_CATEGORY_PATTERNS.purchase_order,
    ...PAYMENT_CATEGORY_PATTERNS.delivery_challan,
    ...PAYMENT_CATEGORY_PATTERNS.payment_proof,
  ].filter((rx) => rx.test(text)).length;

  const correspondenceMatches = PAYMENT_CATEGORY_PATTERNS.buyer_correspondence.filter((rx) =>
    rx.test(text)
  ).length;

  const monetaryMatches = GENERAL_MONETARY_PATTERNS.filter((rx) => rx.test(text)).length;

  const rawModelType = modelOutput?.documentType || 'unknown';
  const category = normalizeDocumentCategory(rawModelType);
  const rawRelevance = modelOutput?.relevanceStatus || null;
  const rawScore =
    typeof modelOutput?.confidenceScore === 'number' &&
    Number.isFinite(modelOutput.confidenceScore)
      ? Math.max(0, Math.min(1, modelOutput.confidenceScore))
      : null;

  const verifiedModelSnippets = collectVerifiedModelEvidence(
    modelOutput?.supportingEvidence,
    text
  );

  // 1. Explicit irrelevant classification by AI or strong non-payment domain content safeguard
  const contentClearlyIrrelevant =
    bestIrrelevant.count >= 2 && strongBillingMatches === 0 && correspondenceMatches === 0;
  const marksheetOverwhelmed =
    bestIrrelevant.domain === 'academic marksheet / transcript' &&
    bestIrrelevant.count >= 2 &&
    strongBillingMatches <= 1;

  if (
    category.id === 'irrelevant_document' ||
    rawRelevance === RELEVANCE_STATUSES.IRRELEVANT ||
    contentClearlyIrrelevant ||
    marksheetOverwhelmed
  ) {
    const snippets =
      verifiedModelSnippets.length > 0
        ? verifiedModelSnippets
        : collectMatchingSnippets(redactedPages, bestIrrelevant.patterns, 3);
    const reason =
      modelOutput?.classificationReason?.trim() &&
      (category.id === 'irrelevant_document' ||
        rawRelevance === RELEVANCE_STATUSES.IRRELEVANT)
        ? modelOutput.classificationReason.trim()
        : bestIrrelevant.domain
          ? `Document content matches ${bestIrrelevant.domain} and does not belong to a supported payment recovery category (${SUPPORTED_PAYMENT_RECOVERY_CATEGORIES.join(', ')}).`
          : `Document content does not belong to a supported payment recovery category (${SUPPORTED_PAYMENT_RECOVERY_CATEGORIES.join(', ')}).`;

    return {
      document_type: 'irrelevant_document',
      relevance_status: RELEVANCE_STATUSES.IRRELEVANT,
      confidence_score: rawScore ?? (bestIrrelevant.count >= 2 ? 0.92 : 0.8),
      reason,
      supporting_evidence: snippets,
    };
  }

  // 2. Uncertain / low-confidence / ambiguous content guard
  const totalPaymentEvidenceSignals =
    strongBillingMatches + correspondenceMatches + monetaryMatches;
  const lowConfidenceModel = rawScore !== null && rawScore < 0.6;
  const weakOrAmbiguousContent =
    (category.id === 'buyer_correspondence' || category.id === 'other_payment_document') &&
    totalPaymentEvidenceSignals === 0;

  if (
    category.id === 'uncertain' ||
    rawRelevance === RELEVANCE_STATUSES.UNCERTAIN ||
    lowConfidenceModel ||
    weakOrAmbiguousContent
  ) {
    const reason =
      modelOutput?.classificationReason?.trim() ||
      (lowConfidenceModel
        ? `Classification confidence (${Math.round((rawScore ?? 0) * 100)}%) is too low to verify automatically; manual review required.`
        : 'Could not confidently identify this document as payment-related; manual review required before evidence verification.');

    return {
      document_type: 'uncertain',
      relevance_status: RELEVANCE_STATUSES.UNCERTAIN,
      confidence_score: rawScore ?? 0.35,
      reason,
      supporting_evidence: verifiedModelSnippets,
    };
  }

  // 3. Verified relevant payment-recovery category
  const catPatterns = PAYMENT_CATEGORY_PATTERNS[category.id] || GENERAL_MONETARY_PATTERNS;
  const snippets =
    verifiedModelSnippets.length > 0
      ? verifiedModelSnippets
      : collectMatchingSnippets(redactedPages, catPatterns, 3);

  return {
    document_type: category.id,
    relevance_status: RELEVANCE_STATUSES.RELEVANT,
    confidence_score: rawScore ?? 0.9,
    reason:
      modelOutput?.classificationReason?.trim() ||
      `Classified as ${category.label} based on extracted payment recovery content.`,
    supporting_evidence: snippets,
  };
}
