export const RELEVANCE_STATUSES = {
  RELEVANT: 'relevant',
  IRRELEVANT: 'irrelevant',
  UNCERTAIN: 'uncertain',
};

export const DOCUMENT_CATEGORIES = [
  {
    id: 'invoice',
    label: 'Invoice',
    shortLabel: 'INVOICE',
    caseDocType: 'invoice',
    relevanceStatus: RELEVANCE_STATUSES.RELEVANT,
  },
  {
    id: 'purchase_order',
    label: 'Purchase Order',
    shortLabel: 'PURCHASE ORDER',
    caseDocType: 'po',
    relevanceStatus: RELEVANCE_STATUSES.RELEVANT,
  },
  {
    id: 'delivery_challan',
    label: 'Delivery Challan',
    shortLabel: 'DELIVERY CHALLAN',
    caseDocType: 'challan',
    relevanceStatus: RELEVANCE_STATUSES.RELEVANT,
  },
  {
    id: 'payment_proof',
    label: 'Payment Proof / Payment Receipt',
    shortLabel: 'PAYMENT PROOF',
    caseDocType: 'payment_proof',
    relevanceStatus: RELEVANCE_STATUSES.RELEVANT,
  },
  {
    id: 'buyer_correspondence',
    label: 'Buyer Correspondence',
    shortLabel: 'BUYER CORRESPONDENCE',
    caseDocType: 'correspondence',
    relevanceStatus: RELEVANCE_STATUSES.RELEVANT,
  },
  {
    id: 'other_payment_document',
    label: 'Other Payment-Related Document',
    shortLabel: 'OTHER PAYMENT-RELATED DOCUMENT',
    caseDocType: 'other_payment_document',
    relevanceStatus: RELEVANCE_STATUSES.RELEVANT,
  },
  {
    id: 'irrelevant_document',
    label: 'Irrelevant Document',
    shortLabel: 'IRRELEVANT DOCUMENT',
    caseDocType: 'irrelevant',
    relevanceStatus: RELEVANCE_STATUSES.IRRELEVANT,
  },
  {
    id: 'uncertain',
    label: 'Uncertain / Requires Manual Review',
    shortLabel: 'UNCERTAIN / REVIEW REQUIRED',
    caseDocType: 'uncertain',
    relevanceStatus: RELEVANCE_STATUSES.UNCERTAIN,
  },
];

export const SUPPORTED_PAYMENT_RECOVERY_CATEGORIES = [
  'Invoice',
  'Purchase Order',
  'Delivery Challan',
  'Payment Proof',
  'Buyer Correspondence',
];

const CATEGORY_MAP = new Map(DOCUMENT_CATEGORIES.map((c) => [c.id, c]));

const CATEGORY_ALIASES = {
  po: 'purchase_order',
  purchase_order: 'purchase_order',
  invoice: 'invoice',
  challan: 'delivery_challan',
  delivery_challan: 'delivery_challan',
  payment_proof: 'payment_proof',
  payment_receipt: 'payment_proof',
  correspondence: 'buyer_correspondence',
  buyer_correspondence: 'buyer_correspondence',
  other_payment_document: 'other_payment_document',
  other_payment_related: 'other_payment_document',
  irrelevant: 'irrelevant_document',
  irrelevant_document: 'irrelevant_document',
  uncertain: 'uncertain',
  unknown: 'uncertain',
};

export function normalizeDocumentCategory(rawType) {
  const key = String(rawType || '').trim().toLowerCase();
  const canonicalId = CATEGORY_ALIASES[key] || 'uncertain';
  return CATEGORY_MAP.get(canonicalId) || CATEGORY_MAP.get('uncertain');
}

export function isIrrelevantDocumentRecord(doc) {
  if (!doc) return false;
  return (
    doc.relevanceStatus === RELEVANCE_STATUSES.IRRELEVANT ||
    doc.classification?.relevance_status === RELEVANCE_STATUSES.IRRELEVANT ||
    doc.extractStatus === 'irrelevant' ||
    doc.type === 'irrelevant'
  );
}

export function isUncertainDocumentRecord(doc) {
  if (!doc || isIrrelevantDocumentRecord(doc)) return false;
  return (
    doc.relevanceStatus === RELEVANCE_STATUSES.UNCERTAIN ||
    doc.classification?.relevance_status === RELEVANCE_STATUSES.UNCERTAIN ||
    doc.extractStatus === 'uncertain_needs_review' ||
    doc.extractStatus === 'unreadable_needs_manual_entry' ||
    doc.type === 'uncertain'
  );
}

export function isRelevantDocumentRecord(doc) {
  if (!doc) return false;
  if (isIrrelevantDocumentRecord(doc) || isUncertainDocumentRecord(doc)) {
    return false;
  }
  if (doc.extractStatus === 'error') {
    return false;
  }
  return true;
}
