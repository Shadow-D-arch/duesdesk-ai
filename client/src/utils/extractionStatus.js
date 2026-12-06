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
      field.evidenceStatus === 'unparseable_amount'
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

export function getValidationGateState(caseRecord) {
  const fields = caseRecord?.extractedFields || [];
  const docs = caseRecord?.documents || [];
  const invoiceDocIds = new Set(
    docs.filter((d) => d.type === 'invoice').map((d) => d.id)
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

  const hasInvoiceDoc = docs.some((d) => d.type === 'invoice');
  const missingInvoiceDueDate = hasInvoiceDoc && !caseRecord?.dueDate;

  const needsReviewCount = needsReviewFields.length;
  const awaitingConfirmCount = awaitingConfirmFields.length;
  const unresolvedCount = unresolvedFields.length;
  const blocked = needsReviewCount > 0 || awaitingConfirmCount > 0;

  let reviewHeaderText = 'No extracted fields yet';
  if (presentFields.length > 0) {
    if (needsReviewCount > 0) {
      reviewHeaderText = `${needsReviewCount} field(s) need your review`;
    } else if (awaitingConfirmCount > 0) {
      reviewHeaderText = `0 fields need review · ${awaitingConfirmCount} evidence-verified field(s) ready to confirm`;
    } else {
      reviewHeaderText = '0 fields need review · All present fields confirmed';
    }
  }

  let gateMessage = 'All present fields confirmed — ready for reconciliation.';
  if (needsReviewCount > 0 && awaitingConfirmCount > 0) {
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
 * Definition: a document is verified when all its present fields are
 * evidence-verified or human-confirmed (or explicitly marked missing) and none
 * need review (plus unreadable/error docs or invoices with missing due dates
 * remain unverified).
 */
export function isDocumentVerified(doc, allFields = [], caseRecord = null) {
  if (!doc) return false;
  if (
    doc.extractStatus === 'error' ||
    doc.extractStatus === 'unreadable_needs_manual_entry'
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
      f.evidenceStatus !== 'unparseable_amount'
    );
  });
}

export function getDocumentVerificationSummary(caseRecord) {
  const docs = caseRecord?.documents || [];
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
