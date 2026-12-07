import {
  isIrrelevantDocumentRecord,
  isRelevantDocumentRecord,
  isUncertainDocumentRecord,
  normalizeDocumentCategory,
  RELEVANCE_STATUSES,
  SUPPORTED_PAYMENT_RECOVERY_CATEGORIES,
} from '@shared/constants/documentRelevance.js';

export function isEmptyFieldValue(value) {
  return (
    value === null ||
    value === undefined ||
    String(value).replace(/\s+/g, ' ').trim() === ''
  );
}

export function isNotPresentField(field) {
  if (!field || field.explicitlyMissing) return false;
  const markedNotPresent =
    field.status === 'not_present' || field.evidenceStatus === 'not_present';
  return markedNotPresent && isEmptyFieldValue(field.value);
}

export function isFieldNeedingReview(field) {
  if (!field || isNotPresentField(field)) return false;
  if (field.confirmed || field.explicitlyMissing) return false;
  return Boolean(
    field.needsReview ||
      field.status === 'needs_review' ||
      field.evidenceStatus === 'needs_review' ||
      field.evidenceStatus === 'evidence_not_found' ||
      field.evidenceStatus === 'unparseable_amount' ||
      field.evidenceStatus === 'uncertain_document'
  );
}

export function getFieldStatusMeta(field) {
  if (!field) {
    return {
      key: 'unknown',
      label: 'Pending',
      chipClass: 'status-chip--draft',
    };
  }
  if (isNotPresentField(field)) {
    return {
      key: 'not_present',
      label: 'Not in this document',
      chipClass: 'status-chip--draft',
    };
  }
  if (field.confirmed) {
    return {
      key: 'human_confirmed',
      label: 'Human confirmed',
      chipClass: 'status-chip--paid',
    };
  }
  if (field.explicitlyMissing) {
    return {
      key: 'marked_missing',
      label: 'Not in document',
      chipClass: 'status-chip--uploaded',
    };
  }
  if (isFieldNeedingReview(field)) {
    return {
      key: 'needs_review',
      label: 'Needs review',
      chipClass: 'status-chip--review',
    };
  }
  return {
    key: 'evidence_verified',
    label: 'Evidence verified',
    chipClass: 'status-chip--awaiting',
  };
}

export function getDocumentRelevanceMeta(doc) {
  if (!doc) return null;

  if (isIrrelevantDocumentRecord(doc)) {
    return {
      status: RELEVANCE_STATUSES.IRRELEVANT,
      categoryLabel: 'IRRELEVANT DOCUMENT',
      heading: 'DOCUMENT NOT RELEVANT',
      statusLine: 'RELEVANCE: NOT RELEVANT',
      message:
        'This document does not appear to belong to a supported payment recovery category.',
      supportedCategories: SUPPORTED_PAYMENT_RECOVERY_CATEGORIES,
      reason:
        doc.classification?.reason ||
        doc.summary ||
        'Document content is outside payment recovery scope.',
      confidenceScore: doc.classification?.confidence_score ?? null,
      supportingEvidence: doc.classification?.supporting_evidence || [],
    };
  }

  if (isUncertainDocumentRecord(doc)) {
    return {
      status: RELEVANCE_STATUSES.UNCERTAIN,
      categoryLabel: 'UNCERTAIN / REVIEW REQUIRED',
      heading: 'DOCUMENT REVIEW REQUIRED',
      statusLine: 'RELEVANCE: UNCERTAIN',
      message:
        'We could not confidently identify this document as payment-related. Please review it before proceeding.',
      supportedCategories: SUPPORTED_PAYMENT_RECOVERY_CATEGORIES,
      reason:
        doc.classification?.reason ||
        doc.summary ||
        'Classification confidence is too low to confirm payment relevance.',
      confidenceScore: doc.classification?.confidence_score ?? null,
      supportingEvidence: doc.classification?.supporting_evidence || [],
    };
  }

  const rawCategory = doc.classification?.document_type || doc.documentType || doc.type;
  const cat = normalizeDocumentCategory(rawCategory);
  return {
    status: RELEVANCE_STATUSES.RELEVANT,
    categoryLabel: cat.shortLabel,
    heading: `DOCUMENT TYPE: ${cat.shortLabel}`,
    statusLine: 'RELEVANCE: RELEVANT',
    message: 'The document can proceed to evidence verification.',
    supportedCategories: SUPPORTED_PAYMENT_RECOVERY_CATEGORIES,
    reason:
      doc.classification?.reason ||
      `Classified as ${cat.label} and cleared for evidence verification.`,
    confidenceScore: doc.classification?.confidence_score ?? null,
    supportingEvidence: doc.classification?.supporting_evidence || [],
  };
}

export function getValidationGateState(caseRecord) {
  const fields = caseRecord?.extractedFields || [];
  const docs = caseRecord?.documents || [];
  const irrelevantDocs = docs.filter(isIrrelevantDocumentRecord);
  const uncertainDocs = docs.filter(isUncertainDocumentRecord);
  const relevantDocs = docs.filter(isRelevantDocumentRecord);
  const invoiceDocIds = new Set(
    relevantDocs.filter((d) => d.type === 'invoice').map((d) => d.id)
  );
  const isMissingInvoiceDueField = (f) =>
    Boolean(
      invoiceDocIds.has(f?.docId) &&
        (f?.key === 'due_date' || /\bdue[\s_-]?date\b/i.test(f?.label || '')) &&
        !caseRecord?.dueDate &&
        !f?.explicitlyMissing &&
        !f?.confirmed &&
        isEmptyFieldValue(f?.value)
    );

  const presentFields = fields.filter(
    (f) => !isNotPresentField(f) || isMissingInvoiceDueField(f)
  );
  const notPresentFields = fields.filter(
    (f) => isNotPresentField(f) && !isMissingInvoiceDueField(f)
  );

  const needsReviewFields = presentFields.filter(
    (f) => isFieldNeedingReview(f) || isMissingInvoiceDueField(f)
  );
  const awaitingConfirmFields = presentFields.filter(
    (f) =>
      !f.confirmed &&
      !f.explicitlyMissing &&
      !isFieldNeedingReview(f) &&
      !isMissingInvoiceDueField(f)
  );
  const unresolvedFields = presentFields.filter(
    (f) => !f.confirmed && !f.explicitlyMissing
  );

  const hasInvoiceDoc = relevantDocs.some((d) => d.type === 'invoice');
  const missingInvoiceDueDate = hasInvoiceDoc && !caseRecord?.dueDate;

  const needsReviewCount = needsReviewFields.length;
  const awaitingConfirmCount = awaitingConfirmFields.length;
  const unresolvedCount = unresolvedFields.length;
  const irrelevantCount = irrelevantDocs.length;
  const uncertainCount = uncertainDocs.length;
  const noRelevantDocsExtracted = docs.length > 0 && relevantDocs.length === 0;
  const blocked =
    needsReviewCount > 0 ||
    awaitingConfirmCount > 0 ||
    uncertainCount > 0 ||
    noRelevantDocsExtracted;

  let reviewHeaderText = 'No extracted fields yet';
  if (uncertainCount > 0) {
    reviewHeaderText = `${uncertainCount} uncertain document(s) require manual review`;
  } else if (noRelevantDocsExtracted) {
    reviewHeaderText = `${irrelevantCount} irrelevant document(s) blocked · Upload relevant payment PDF`;
  } else if (presentFields.length > 0) {
    if (needsReviewCount > 0) {
      reviewHeaderText = `${needsReviewCount} field(s) need your review`;
    } else if (awaitingConfirmCount > 0) {
      reviewHeaderText = `0 fields need review · ${awaitingConfirmCount} evidence-verified field(s) ready to confirm`;
    } else {
      reviewHeaderText = '0 fields need review · All present fields confirmed';
    }
  }

  let gateMessage = 'All present fields confirmed — ready for reconciliation.';
  if (uncertainCount > 0) {
    gateMessage = `Review or replace ${uncertainCount} uncertain document(s) before reconciliation.`;
  } else if (noRelevantDocsExtracted) {
    gateMessage =
      'Only irrelevant document(s) are attached. Remove rejected file(s) and upload a relevant payment recovery document to proceed.';
  } else if (needsReviewCount > 0 && awaitingConfirmCount > 0) {
    gateMessage = `${needsReviewCount} field(s) need your review and ${awaitingConfirmCount} evidence-verified field(s) await confirmation before reconciliation.`;
  } else if (needsReviewCount > 0) {
    gateMessage = `Resolve or confirm ${needsReviewCount} field(s) that need review before reconciliation.`;
  } else if (awaitingConfirmCount > 0) {
    gateMessage = `Click "Confirm all evidence-verified fields" (or confirm each of the ${awaitingConfirmCount} field(s)) before reconciliation.`;
  }

  return {
    presentFields,
    notPresentFields,
    needsReviewFields,
    awaitingConfirmFields,
    unresolvedFields,
    irrelevantDocs,
    uncertainDocs,
    relevantDocs,
    irrelevantCount,
    uncertainCount,
    noRelevantDocsExtracted,
    needsReviewCount,
    awaitingConfirmCount,
    unresolvedCount,
    hasInvoiceDoc,
    missingInvoiceDueDate,
    blocked,
    reviewHeaderText,
    gateMessage,
  };
}

/**
 * Definition: a document is verified when it is relevant AND all its present fields are
 * evidence-verified or human-confirmed (or explicitly marked missing) and none
 * need review (plus unreadable/error/irrelevant/uncertain docs or invoices with
 * missing due dates remain unverified).
 */
export function isDocumentVerified(doc, allFields = [], caseRecord = null) {
  if (!doc) return false;
  if (isIrrelevantDocumentRecord(doc) || isUncertainDocumentRecord(doc)) {
    return false;
  }
  if (
    doc.extractStatus === 'error' ||
    doc.extractStatus === 'unreadable_needs_manual_entry' ||
    doc.extractStatus === 'irrelevant' ||
    doc.extractStatus === 'uncertain_needs_review'
  ) {
    return false;
  }
  if (doc.type === 'invoice' && caseRecord && !caseRecord.dueDate) {
    return false;
  }

  const docFields = (allFields || []).filter((f) => f.docId === doc.id);
  if (docFields.length === 0) {
    return Boolean(doc.verified);
  }

  const presentFields = docFields.filter((f) => !isNotPresentField(f));
  if (presentFields.length === 0) {
    return doc.extractStatus === 'extracted' || Boolean(doc.verified);
  }

  return presentFields.every((f) => {
    if (isFieldNeedingReview(f)) return false;
    if (f.confirmed || f.explicitlyMissing) return true;
    return (
      !f.needsReview &&
      f.evidenceStatus !== 'evidence_not_found' &&
      f.evidenceStatus !== 'unparseable_amount' &&
      f.evidenceStatus !== 'uncertain_document'
    );
  });
}

export function getDocumentVerificationSummary(caseRecord) {
  const docs = (caseRecord?.documents || []).filter(
    (d) => !isIrrelevantDocumentRecord(d)
  );
  const fields = caseRecord?.extractedFields || [];
  const totalDocs = docs.length;
  const verifiedDocs = docs.filter((doc) =>
    isDocumentVerified(doc, fields, caseRecord)
  ).length;
  const verifiedPct =
    totalDocs > 0 ? Math.round((verifiedDocs / totalDocs) * 100) : 0;

  return {
    verifiedDocs,
    totalDocs,
    verifiedPct,
  };
}
