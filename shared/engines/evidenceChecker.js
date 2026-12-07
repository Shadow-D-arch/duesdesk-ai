import {
  isIrrelevantDocumentRecord,
  isRelevantDocumentRecord,
  isUncertainDocumentRecord,
} from '../constants/documentRelevance.js';

/**
 * Deterministic evidence completeness inspector.
 * Classifies relevant case artifacts and fields into:
 * received, missing, conflicting, needsConfirmation, plus rejected/uncertain tracking.
 */
export function checkCaseEvidence(caseRecord, reconciliationResult = null) {
  const allDocs = caseRecord.documents || [];
  const docs = allDocs.filter(isRelevantDocumentRecord);
  const rejected = allDocs.filter(isIrrelevantDocumentRecord);
  const uncertain = allDocs.filter(isUncertainDocumentRecord);
  const fields = caseRecord.extractedFields || [];
  const discrepancies = reconciliationResult?.discrepancies || caseRecord.discrepancies || [];

  const received = [];
  const missing = [];
  const conflicting = [];
  const needsConfirmation = [];

  const expectedDocTypes = [
    { type: 'po', label: 'Purchase Order' },
    { type: 'invoice', label: 'GST Tax Invoice' },
    { type: 'challan', label: 'Delivery Challan / Signed POD' },
    { type: 'payment_proof', label: 'Payment Proof / Bank Advice' },
  ];

  const verifiedDocs = docs.filter((d) => d.verified).length;

  for (const expected of expectedDocTypes) {
    const doc = docs.find((d) => d.type === expected.type);
    if (doc) {
      received.push({
        id: `recv-${expected.type}`,
        label: `${expected.label} (${doc.code || doc.fileName || 'Attached'})`,
        documentRef: doc.code || doc.fileName || expected.label,
      });
    } else if (expected.type !== 'payment_proof' || (caseRecord.payments || []).length > 0) {
      // Missing PO, Invoice, or Delivery proof is always flagged as missing evidence;
      // payment proof is only missing if payments exist or expected
      if (expected.type !== 'payment_proof') {
        missing.push({
          id: `miss-${expected.type}`,
          label: `Missing ${expected.label}`,
          reason:
            expected.type === 'challan'
              ? 'No signed delivery proof present; undisputed delivered balance remains unverified.'
              : `${expected.label} not present in case file set.`,
        });
      }
    }
  }

  // Due date & credit term strict non-guessing checks
  if (!caseRecord.dueDate) {
    missing.push({
      id: 'miss-due-date',
      label: 'Invoice Due Date',
      reason: 'Absent from documents; DuesDesk does not estimate or invent due dates.',
    });
  }

  for (const field of fields) {
    if (field.needsReview && !field.confirmed) {
      needsConfirmation.push({
        id: `confirm-field-${field.id}`,
        label: `${field.label} (${field.value ?? 'Empty'})`,
        reason: field.reviewReason || 'Low extraction confidence or ambiguous source value.',
        evidenceRef: field.evidenceRef,
      });
    }
  }

  for (const doc of uncertain) {
    needsConfirmation.push({
      id: `confirm-doc-uncertain-${doc.id}`,
      label: `Document review required: ${doc.fileName || doc.title}`,
      reason:
        doc.classification?.reason ||
        doc.summary ||
        'Could not confidently classify document as payment-related.',
      evidenceRef: doc.evidenceRef,
    });
  }

  for (const disc of discrepancies) {
    if (disc.variancePaise > 0) {
      conflicting.push({
        id: `conflict-${disc.id}`,
        label: disc.title,
        reason: disc.detail,
        decision: disc.decision,
      });
    }
    if (disc.decision === 'pending') {
      needsConfirmation.push({
        id: `confirm-disc-${disc.id}`,
        label: `Human review required: ${disc.title}`,
        reason: disc.detail,
      });
    }
  }

  const totalFields = fields.length;
  const confirmedFields = fields.filter((f) => f.confirmed || !f.needsReview).length;
  const totalExpectedCoreDocs = 3; // PO + Invoice + Delivery Challan

  return {
    received,
    missing,
    conflicting,
    needsConfirmation,
    rejected,
    uncertain,
    counts: {
      verifiedDocs,
      totalDocs: docs.length,
      rejectedDocs: rejected.length,
      uncertainDocs: uncertain.length,
      totalExpectedCoreDocs,
      confirmedFields,
      totalFields,
      readinessPct:
        missing.length === 0 &&
        conflicting.length === 0 &&
        needsConfirmation.length === 0 &&
        uncertain.length === 0
          ? 100
          : Math.max(
              15,
              Math.round(
                ((received.length / Math.max(received.length + missing.length, 1)) * 0.6 +
                  (confirmedFields / Math.max(totalFields, 1)) * 0.4) *
                  100
              )
            ),
    },
  };
}
