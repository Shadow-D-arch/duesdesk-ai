import { WORKSPACE_STAGES } from '@shared/constants/caseStatuses.js';
import { isRelevantDocumentRecord } from '@shared/constants/documentRelevance.js';
import { formatINR } from '@shared/constants/money.js';
import {
  arePartyNamesSame,
  GSTIN_FORMAT_RE,
  normalizePartyName,
  validateCalendarDate,
  validateInvoiceRef,
  validateOptionalEmail,
  validateOptionalGstin,
  validatePartyName,
  validateRupeeAmountInput,
} from '@shared/schemas/inputValidation.js';
import {
  getValidationGateState,
  isEmptyFieldValue,
  isFieldNeedingReview,
  isNotPresentField,
} from './extractionStatus.js';
import { todayLocalISO } from './localDate.js';

export const CASE_FILTER_GROUPS = [
  { id: 'All', label: 'All', statuses: null },
  {
    id: 'Needs attention',
    label: 'Needs attention',
    statuses: ['Follow-up required', 'Under review', 'Awaiting payment'],
  },
  {
    id: 'Open',
    label: 'Open',
    statuses: ['Draft', 'Documents uploaded', 'Partially paid'],
  },
  {
    id: 'Done',
    label: 'Done',
    statuses: ['Paid', 'Closed'],
  },
];

export function filterCasesByGroup(cases = [], groupId = 'All') {
  const list = Array.isArray(cases) ? cases : [];
  const group = CASE_FILTER_GROUPS.find((g) => g.id === groupId);
  if (!group || !group.statuses) return list;
  const allowed = new Set(group.statuses);
  return list.filter((item) => allowed.has(item.status));
}

export function countCasesByGroup(cases = [], groupId = 'All') {
  return filterCasesByGroup(cases, groupId).length;
}

export function isDueDateField(field) {
  if (!field) return false;
  const key = String(field.key || '').trim().toLowerCase();
  const label = String(field.label || '').trim().toLowerCase();
  return key === 'due_date' || /\bdue[\s_-]?date\b/.test(label);
}

export function isInvoiceDateField(field) {
  if (!field) return false;
  const key = String(field.key || '').trim().toLowerCase();
  const label = String(field.label || '').trim().toLowerCase();
  return (
    key === 'invoice_date' ||
    key === 'issue_date' ||
    key === 'issued_date' ||
    /\b(?:invoice|issue|issued)[\s_-]?date\b/.test(label)
  );
}

export function isFieldVerifiedOrConfirmed(field) {
  if (!field || field.explicitlyMissing) return false;
  if (isNotPresentField(field)) return false;
  if (isFieldNeedingReview(field)) return false;
  if (isEmptyFieldValue(field.value)) return false;
  if (field.confirmed) return true;
  if (field.status === 'needs_review') return false;
  return (
    field.status === 'human_confirmed' ||
    field.status === 'evidence_verified' ||
    (field.evidenceStatus !== 'evidence_not_found' &&
      field.evidenceStatus !== 'unparseable_amount' &&
      !field.needsReview)
  );
}

/**
 * Amendment 1: Propagates Invoice due date & invoice date onto the case record
 * strictly from "Evidence verified" or "Human confirmed" INVOICE fields.
 * Never propagates from Needs-review, not_present, or explicitlyMissing values.
 */
export function syncDatesFromVerifiedInvoiceFields(caseRecord) {
  if (!caseRecord) return caseRecord;
  const docs = caseRecord.documents || [];
  const fields = caseRecord.extractedFields || [];
  const invoiceDocIds = new Set(
    docs
      .filter((d) => isRelevantDocumentRecord(d) && d.type === 'invoice')
      .map((d) => d.id)
  );
  if (invoiceDocIds.size === 0) return caseRecord;

  const invoiceFields = fields.filter((f) => invoiceDocIds.has(f.docId));
  const dueFields = invoiceFields.filter(isDueDateField);
  const issueFields = invoiceFields.filter(isInvoiceDateField);

  let nextDueDate = caseRecord.dueDate ?? null;
  if (dueFields.length > 0) {
    const qualifyingDue = dueFields.find(isFieldVerifiedOrConfirmed);
    nextDueDate = qualifyingDue ? String(qualifyingDue.value).trim() : null;
  }

  let nextInvoiceDate = caseRecord.invoiceDate ?? null;
  if (issueFields.length > 0) {
    const qualifyingIssue = issueFields.find(isFieldVerifiedOrConfirmed);
    nextInvoiceDate = qualifyingIssue ? String(qualifyingIssue.value).trim() : null;
  } else {
    const extractedInvoice = docs.find(
      (d) =>
        d.type === 'invoice' &&
        d.extractStatus !== 'error' &&
        d.extractStatus !== 'unreadable_needs_manual_entry' &&
        !isEmptyFieldValue(d.issuedDate)
    );
    if (extractedInvoice && !nextInvoiceDate) {
      nextInvoiceDate = String(extractedInvoice.issuedDate).trim();
    }
  }

  return {
    ...caseRecord,
    dueDate: nextDueDate,
    invoiceDate: nextInvoiceDate,
  };
}

/**
 * One highest-priority concise pending action per case:
 * overdue (rank 0) > discrepancy (rank 1) > missing (rank 2) > open balance (rank 3).
 * Capped at maxItems (4 by default) for Home Pending Actions.
 */
export function deriveConcisePendingActions(
  cases = [],
  today = todayLocalISO(),
  { maxItems = 4 } = {}
) {
  const candidates = [];

  for (const item of cases || []) {
    if (!item || item.status === 'Closed' || item.status === 'Paid') continue;

    const invoiceBalance =
      item.financials?.invoiceBalanceClaimedPaise ?? item.invoiceTotalPaise ?? 0;
    const totalPaid = item.financials?.totalPaidPaise ?? 0;
    const discrepancies = item.reconciliation?.discrepancies || [];
    const pendingDisc = discrepancies.find(
      (d) => d.decision === 'pending' && (d.variancePaise || 0) > 0
    );
    const discVariancePaise =
      item.financials?.discrepancyUnderReviewPaise || pendingDisc?.variancePaise || 0;
    const missingCount = item.evidence?.missing?.length || 0;
    const overdueFollowUp = Boolean(
      item.nextFollowUpDate && item.nextFollowUpDate < today
    );
    const overdueInvoice = Boolean(
      item.dueDate && item.dueDate < today && invoiceBalance > 0
    );

    if (overdueFollowUp || overdueInvoice) {
      const reason = overdueFollowUp
        ? `Follow-up overdue (${item.nextFollowUpDate})`
        : `Invoice due ${item.dueDate}`;
      candidates.push({
        id: `act-overdue-${item.id}`,
        caseId: item.id,
        priority: 0,
        title: `${item.invoiceRef}: Overdue (${formatINR(invoiceBalance)})`,
        meta: `${item.buyerName} · ${reason}`,
        kind: 'followup',
        targetStage: clampStageToAllowed('review', item),
      });
      continue;
    }

    if (pendingDisc || discVariancePaise > 0) {
      candidates.push({
        id: `act-disc-${item.id}`,
        caseId: item.id,
        priority: 1,
        title: `${item.invoiceRef}: Decide on ${formatINR(discVariancePaise)} difference`,
        meta: `${item.buyerName} · Pending human decision`,
        kind: 'discrepancy',
        targetStage: clampStageToAllowed('reconcile', item),
      });
      continue;
    }

    if (!item.dueDate || missingCount > 0) {
      candidates.push({
        id: `act-ev-${item.id}`,
        caseId: item.id,
        priority: 2,
        title: `${item.invoiceRef}: ${!item.dueDate ? 'Missing due date' : 'Missing evidence'}`,
        meta: `${item.buyerName} · ${missingCount || 1} gap(s) flagged`,
        kind: 'evidence',
        targetStage: clampStageToAllowed(
          (item.documents || []).length > 0 ? 'validate' : 'upload',
          item
        ),
      });
      continue;
    }

    if (invoiceBalance > 0 || item.nextFollowUpDate) {
      const prefix = totalPaid > 0 ? 'Partially paid — ' : 'Open balance ';
      candidates.push({
        id: `act-open-${item.id}`,
        caseId: item.id,
        priority: 3,
        title: `${item.invoiceRef}: ${prefix}${formatINR(invoiceBalance)}`,
        meta: `${item.buyerName} · ${
          item.nextFollowUpDate
            ? `Follow-up ${item.nextFollowUpDate}`
            : `Status: ${item.status}`
        }`,
        kind: 'followup',
        targetStage: clampStageToAllowed('review', item),
      });
    }
  }

  return candidates
    .sort((a, b) => a.priority - b.priority)
    .slice(0, maxItems)
    .map(({ priority: _priority, ...rest }) => rest);
}

/**
 * Compares user-entered case details against extracted invoice metadata.
 * Amendment 1: runs ONLY on non-synthetic cases with an uploaded/extracted invoice doc,
 * never blocks equal-normalized or "probably the same" names, and compares Claimed Amount
 * strictly against INVOICE TOTAL from the invoice document.
 */
export function checkCaseDetailsAgainstInvoice(caseRecord) {
  if (!caseRecord || caseRecord.syntheticTag) {
    return {
      applicable: false,
      comparedAmountLabel: 'Invoice Total (GST Tax Invoice)',
      rows: [],
      hasBlockingMismatch: false,
      hasSimilarNotice: false,
    };
  }

  const docs = caseRecord.documents || [];
  const invoiceDoc = docs.find(
    (d) =>
      isRelevantDocumentRecord(d) &&
      d.type === 'invoice' &&
      !d.inMemoryOnly &&
      (d.extractStatus === 'extracted' || d.extractStatus === 'needs_review')
  );

  if (!invoiceDoc) {
    return {
      applicable: false,
      comparedAmountLabel: 'Invoice Total (GST Tax Invoice)',
      rows: [],
      hasBlockingMismatch: false,
      hasSimilarNotice: false,
    };
  }

  const entered = caseRecord.enteredDetails || {};
  const decisions = caseRecord.caseDetailsDecisions || {};

  const enteredBuyer = entered.buyerName ?? caseRecord.buyerName ?? '';
  const enteredSupplier = entered.supplierName ?? caseRecord.supplierName ?? '';
  const enteredRef = entered.invoiceRef ?? caseRecord.invoiceRef ?? '';
  const enteredAmountPaise =
    typeof entered.invoiceAmountPaise === 'number'
      ? entered.invoiceAmountPaise
      : caseRecord.invoiceTotalPaise ?? null;

  const docBuyer = invoiceDoc.extractedBuyerName ?? null;
  const docSupplier = invoiceDoc.extractedSupplierName ?? null;
  const docRef = invoiceDoc.extractedInvoiceRef || invoiceDoc.code || null;
  const docAmountPaise =
    typeof invoiceDoc.extractedAmountPaise === 'number'
      ? invoiceDoc.extractedAmountPaise
      : null;

  function findGstinFromInvoiceFields(role) {
    const fields = caseRecord.extractedFields || [];
    const supplierSet = new Set();
    const buyerSet = new Set();

    for (const f of fields) {
      if (f.docId !== invoiceDoc.id || !f.value) continue;
      const meta = `${f.key || ''} ${f.label || ''}`.toLowerCase();
      if (!/gstin|gst\s*(?:no|number|id)/i.test(meta)) continue;
      if (/\b(?:transporter|transport|carrier|courier|logistics|broker|agent|bank)\b/i.test(meta)) {
        continue;
      }
      const match = String(f.value)
        .toUpperCase()
        .match(/[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]/);
      if (!match || !GSTIN_FORMAT_RE.test(match[0])) continue;
      const isBuyerField =
        /\b(?:buyer(?:'s)?|customer(?:'s)?|recipient(?:'s)?|bill(?:ed)?\s*to|ship(?:ped)?\s*to|purchaser(?:'s)?|consignee(?:'s)?|client(?:'s)?)\b/i.test(
          meta
        );
      const isSupplierField =
        /\b(?:supplier(?:'s)?|seller(?:'s)?|sold\s+by|billed\s+by|vendor(?:'s)?|issuer(?:'s)?|issued\s+by|consignor(?:'s)?|our\s+gstin|company(?:'s)?\s+gstin)\b/i.test(
          meta
        );

      if (isBuyerField && !isSupplierField) buyerSet.add(match[0]);
      if (isSupplierField && !isBuyerField) supplierSet.add(match[0]);
    }

    if (role === 'buyer') return buyerSet.size === 1 ? [...buyerSet][0] : null;
    if (role === 'supplier') return supplierSet.size === 1 ? [...supplierSet][0] : null;
    return null;
  }

  const enteredBuyerGstin = String(entered.buyerGstin ?? caseRecord.buyerGstin ?? '')
    .trim()
    .toUpperCase();
  const enteredSupplierGstin = String(
    entered.supplierGstin ?? caseRecord.supplierGstin ?? ''
  )
    .trim()
    .toUpperCase();
  const docBuyerGstin =
    (invoiceDoc.extractedBuyerGstin &&
      String(invoiceDoc.extractedBuyerGstin).trim().toUpperCase()) ||
    findGstinFromInvoiceFields('buyer');
  const docSupplierGstin =
    (invoiceDoc.extractedSupplierGstin &&
      String(invoiceDoc.extractedSupplierGstin).trim().toUpperCase()) ||
    findGstinFromInvoiceFields('supplier');

  function compareGstin(key, label, userVal, docVal) {
    const decision = decisions[key];
    if (!docVal) {
      return {
        key,
        label,
        status: 'not_extracted',
        userDisplay: userVal || '—',
        docDisplay: 'Not extracted on invoice',
        rawDocValue: null,
        blocking: false,
      };
    }
    if (userVal === docVal) {
      return {
        key,
        label,
        status: 'match',
        userDisplay: userVal,
        docDisplay: docVal,
        rawDocValue: docVal,
        blocking: false,
      };
    }
    if (decision?.status === 'keep_entry' && decision?.note) {
      return {
        key,
        label,
        status: 'kept_entry',
        userDisplay: userVal,
        docDisplay: docVal,
        rawDocValue: docVal,
        note: decision.note,
        blocking: false,
      };
    }
    return {
      key,
      label,
      status: 'mismatch',
      userDisplay: userVal,
      docDisplay: docVal,
      rawDocValue: docVal,
      blocking: true,
    };
  }

  function compareParty(key, label, userVal, docVal) {
    const decision = decisions[key];
    if (!docVal) {
      return {
        key,
        label,
        status: 'not_extracted',
        userDisplay: userVal || '—',
        docDisplay: 'Not extracted on invoice',
        rawDocValue: null,
        blocking: false,
      };
    }

    const normUser = normalizePartyName(userVal);
    const normDoc = normalizePartyName(docVal);

    if (normUser && normDoc && normUser === normDoc) {
      return {
        key,
        label,
        status: 'match',
        userDisplay: userVal,
        docDisplay: docVal,
        rawDocValue: docVal,
        blocking: false,
      };
    }

    const contained =
      normUser &&
      normDoc &&
      ((normUser.length >= 4 && normDoc.includes(normUser)) ||
        (normDoc.length >= 4 && normUser.includes(normDoc)));

    if (contained) {
      if (decision?.status === 'confirmed_similar' || decision?.status === 'use_doc') {
        return {
          key,
          label,
          status: 'match',
          userDisplay: userVal,
          docDisplay: docVal,
          rawDocValue: docVal,
          blocking: false,
        };
      }
      return {
        key,
        label,
        status: 'probably_same',
        userDisplay: userVal,
        docDisplay: docVal,
        rawDocValue: docVal,
        blocking: false,
      };
    }

    if (decision?.status === 'keep_entry' && decision?.note) {
      return {
        key,
        label,
        status: 'kept_entry',
        userDisplay: userVal,
        docDisplay: docVal,
        rawDocValue: docVal,
        note: decision.note,
        blocking: false,
      };
    }

    return {
      key,
      label,
      status: 'mismatch',
      userDisplay: userVal || '—',
      docDisplay: docVal,
      rawDocValue: docVal,
      blocking: true,
    };
  }

  function compareInvoiceRef() {
    const key = 'invoiceRef';
    const label = 'Invoice reference';
    const decision = decisions[key];
    if (!docRef) {
      return {
        key,
        label,
        status: 'not_extracted',
        userDisplay: enteredRef || '—',
        docDisplay: 'Not extracted on invoice',
        rawDocValue: null,
        blocking: false,
      };
    }
    const normUser = String(enteredRef || '').trim().toUpperCase();
    const normDoc = String(docRef || '').trim().toUpperCase();
    if (normUser && normDoc && normUser === normDoc) {
      return {
        key,
        label,
        status: 'match',
        userDisplay: normUser,
        docDisplay: normDoc,
        rawDocValue: normDoc,
        blocking: false,
      };
    }
    if (decision?.status === 'keep_entry' && decision?.note) {
      return {
        key,
        label,
        status: 'kept_entry',
        userDisplay: enteredRef,
        docDisplay: normDoc,
        rawDocValue: normDoc,
        note: decision.note,
        blocking: false,
      };
    }
    return {
      key,
      label,
      status: 'mismatch',
      userDisplay: enteredRef || '—',
      docDisplay: normDoc,
      rawDocValue: normDoc,
      blocking: true,
    };
  }

  function compareAmount() {
    const key = 'invoiceAmountPaise';
    const label = 'Claimed amount vs Invoice Total';
    const decision = decisions[key];
    if (docAmountPaise === null) {
      return {
        key,
        label,
        status: 'not_extracted',
        userDisplay: enteredAmountPaise !== null ? formatINR(enteredAmountPaise) : '—',
        docDisplay: 'Invoice Total not extracted',
        rawDocValue: null,
        blocking: false,
      };
    }
    if (enteredAmountPaise === docAmountPaise) {
      return {
        key,
        label,
        status: 'match',
        userDisplay: formatINR(enteredAmountPaise),
        docDisplay: formatINR(docAmountPaise),
        rawDocValue: docAmountPaise,
        blocking: false,
      };
    }
    if (decision?.status === 'keep_entry' && decision?.note) {
      return {
        key,
        label,
        status: 'kept_entry',
        userDisplay: formatINR(enteredAmountPaise),
        docDisplay: formatINR(docAmountPaise),
        rawDocValue: docAmountPaise,
        note: decision.note,
        blocking: false,
      };
    }
    return {
      key,
      label,
      status: 'mismatch',
      userDisplay: enteredAmountPaise !== null ? formatINR(enteredAmountPaise) : '—',
      docDisplay: formatINR(docAmountPaise),
      rawDocValue: docAmountPaise,
      blocking: true,
    };
  }

  const rows = [
    compareParty('buyerName', 'Buyer company', enteredBuyer, docBuyer),
    compareParty('supplierName', 'Supplier company', enteredSupplier, docSupplier),
    ...(enteredBuyerGstin
      ? [compareGstin('buyerGstin', 'Buyer GSTIN', enteredBuyerGstin, docBuyerGstin)]
      : []),
    ...(enteredSupplierGstin
      ? [compareGstin('supplierGstin', 'Supplier GSTIN', enteredSupplierGstin, docSupplierGstin)]
      : []),
    compareInvoiceRef(),
    compareAmount(),
  ];

  return {
    applicable: true,
    comparedAmountLabel: `Invoice Total from ${invoiceDoc.fileName || 'invoice document'}`,
    rows,
    hasBlockingMismatch: rows.some((r) => r.blocking),
    hasSimilarNotice: rows.some((r) => r.status === 'probably_same'),
  };
}

/**
 * Non-blocking legacy format detector (Amendment 2: lenient load, strict input).
 * Flags old/non-conforming fields without hiding or rejecting the stored case.
 */
export function findCaseFormatWarnings(caseRecord) {
  if (!caseRecord) return [];
  const warnings = [];

  const buyerCheck = validatePartyName(caseRecord.buyerName, 'Buyer company');
  if (!buyerCheck.valid) warnings.push(`Buyer company: ${buyerCheck.error}`);

  const supplierCheck = validatePartyName(caseRecord.supplierName, 'Supplier company');
  if (!supplierCheck.valid) warnings.push(`Supplier company: ${supplierCheck.error}`);

  if (
    buyerCheck.valid &&
    supplierCheck.valid &&
    arePartyNamesSame(caseRecord.buyerName, caseRecord.supplierName)
  ) {
    warnings.push('Buyer and supplier match after normalization.');
  }

  const refCheck = validateInvoiceRef(caseRecord.invoiceRef);
  if (!refCheck.valid) warnings.push(`Invoice reference: ${refCheck.error}`);

  if (caseRecord.buyerEmail) {
    const emailCheck = validateOptionalEmail(caseRecord.buyerEmail);
    if (!emailCheck.valid) warnings.push(`Contact email: ${emailCheck.error}`);
  }

  if (caseRecord.buyerGstin) {
    const buyerGstinCheck = validateOptionalGstin(caseRecord.buyerGstin, 'Buyer GSTIN');
    if (!buyerGstinCheck.valid) warnings.push(`Buyer GSTIN: ${buyerGstinCheck.error}`);
  }

  if (caseRecord.supplierGstin) {
    const supplierGstinCheck = validateOptionalGstin(caseRecord.supplierGstin, 'Supplier GSTIN');
    if (!supplierGstinCheck.valid) warnings.push(`Supplier GSTIN: ${supplierGstinCheck.error}`);
  }

  if (caseRecord.dueDate) {
    const dueCheck = validateCalendarDate(caseRecord.dueDate, {
      required: false,
      label: 'Due date',
    });
    if (!dueCheck.valid) warnings.push(dueCheck.error);
  }

  if (caseRecord.invoiceDate) {
    const invCheck = validateCalendarDate(caseRecord.invoiceDate, {
      required: false,
      label: 'Invoice date',
    });
    if (!invCheck.valid) warnings.push(invCheck.error);
  }

  if (
    typeof caseRecord.invoiceTotalPaise === 'number' &&
    caseRecord.invoiceTotalPaise > 0
  ) {
    const amtCheck = validateRupeeAmountInput(
      String(caseRecord.invoiceTotalPaise / 100),
      { label: 'Claimed amount' }
    );
    if (!amtCheck.valid) warnings.push(amtCheck.error);
  }

  return warnings;
}

const STAGE_ORDER = ['upload', 'extract', 'validate', 'reconcile', 'review'];

/**
 * Pure data-driven furthest allowed workflow stage computed solely from gates,
 * extracted evidence, and discrepancy decisions (never self-unlocked by URL or activeStage).
 */
export function getFurthestAllowedStage(caseRecord) {
  if (!caseRecord) return 'upload';
  const docs = caseRecord.documents || [];
  const fields = caseRecord.extractedFields || [];
  const gate = getValidationGateState(caseRecord);
  const caseCheck = checkCaseDetailsAgainstInvoice(caseRecord);
  const discrepancies =
    caseRecord.reconciliation?.discrepancies ?? caseRecord.discrepancies ?? [];
  const openDiscrepancies = discrepancies.filter((d) => d.decision === 'pending');

  const hasExtracted =
    fields.length > 0 ||
    docs.some(
      (d) =>
        d.extractStatus &&
        d.extractStatus !== 'ready' &&
        d.extractStatus !== 'uploading'
    );

  if (!hasExtracted) return 'upload';
  if (gate.blocked || caseCheck.hasBlockingMismatch) return 'validate';
  if (openDiscrepancies.length > 0) return 'reconcile';
  return 'review';
}

export function clampStageToAllowed(targetStage, caseRecord) {
  const furthest = getFurthestAllowedStage(caseRecord);
  const maxIdx = STAGE_ORDER.indexOf(furthest);
  const reqIdx = STAGE_ORDER.indexOf(targetStage);
  if (reqIdx === -1) return furthest;
  return reqIdx <= maxIdx ? STAGE_ORDER[reqIdx] : furthest;
}

/**
 * Pure data-driven stage unlocks & checkmarks computed from caseRecord only
 * (zero reliance on transient UI/session state so reloads and seed cases work).
 */
export function getStageProgressState(caseRecord) {
  const docs = caseRecord?.documents || [];
  const fields = caseRecord?.extractedFields || [];
  const furthestAllowed = getFurthestAllowedStage(caseRecord);
  const furthestIdx = STAGE_ORDER.indexOf(furthestAllowed);
  const activeStage = clampStageToAllowed(caseRecord?.activeStage || 'upload', caseRecord);
  const gate = getValidationGateState(caseRecord);
  const caseCheck = checkCaseDetailsAgainstInvoice(caseRecord);
  const hasCaseMismatch = caseCheck.hasBlockingMismatch;
  const discrepancies =
    caseRecord?.reconciliation?.discrepancies ?? caseRecord?.discrepancies ?? [];
  const openDiscrepancies = discrepancies.filter((d) => d.decision === 'pending');

  const hasExtracted =
    fields.length > 0 ||
    docs.some(
      (d) =>
        d.extractStatus &&
        d.extractStatus !== 'ready' &&
        d.extractStatus !== 'uploading'
    );

  const uploadDone = hasExtracted && gate.relevantDocs.length > 0;
  const extractDone =
    uploadDone && !hasCaseMismatch && gate.awaitingConfirmCount === 0 && gate.uncertainCount === 0;
  const validateDone = uploadDone && !gate.blocked && !hasCaseMismatch;
  const reconcileDone =
    validateDone &&
    openDiscrepancies.length === 0 &&
    (discrepancies.length === 0 || discrepancies.some((d) => d.decision !== 'pending'));
  const reviewDone =
    validateDone &&
    openDiscrepancies.length === 0 &&
    (Boolean(caseRecord?.draftApproved) ||
      caseRecord?.status === 'Paid' ||
      caseRecord?.status === 'Closed');

  const completedById = {
    upload: uploadDone,
    extract: extractDone,
    validate: validateDone,
    reconcile: reconcileDone,
    review: reviewDone,
  };

  return WORKSPACE_STAGES.map((stage, idx) => ({
    ...stage,
    unlocked: idx <= furthestIdx,
    completed: Boolean(completedById[stage.id]),
    active: activeStage === stage.id,
  }));
}

/**
 * Returns the first stage that is not yet complete using data-driven progress,
 * clamped to the furthest allowed stage, or 'review' when all stages are complete.
 */
export function resolveDefaultLandingStage(caseRecord) {
  if (!caseRecord) return 'upload';
  const stages = getStageProgressState(caseRecord);
  const firstIncomplete = stages.find((s) => !s.completed);
  const target = firstIncomplete ? firstIncomplete.id : 'review';
  return clampStageToAllowed(target, caseRecord);
}

/**
 * Pure descriptor for the bottom StickyActionBar.
 */
export function getStickyActionBarState(
  caseRecord,
  { stagedFileCount = 0, extracting = false } = {}
) {
  if (!caseRecord) {
    return {
      stageId: 'upload',
      primaryLabel: 'Extract documents',
      action: 'noop',
      disabled: true,
      helperText: '',
    };
  }

  const stageId = caseRecord.activeStage || 'upload';
  const docs = caseRecord.documents || [];
  const fields = caseRecord.extractedFields || [];
  const gate = getValidationGateState(caseRecord);
  const caseCheck = checkCaseDetailsAgainstInvoice(caseRecord);

  if (stageId === 'upload') {
    const hasExtractedDocs =
      fields.length > 0 ||
      docs.some((d) => d.extractStatus && d.extractStatus !== 'ready');
    if (stagedFileCount === 0 && hasExtractedDocs) {
      if (gate.noRelevantDocsExtracted) {
        return {
          stageId,
          primaryLabel: 'Continue to Extract',
          action: 'go_to_extract',
          disabled: false,
          helperText: `${gate.irrelevantCount} irrelevant document(s) rejected. Upload a supported payment recovery PDF to proceed.`,
        };
      }
      return {
        stageId,
        primaryLabel: 'Continue to Extract',
        action: 'go_to_extract',
        disabled: false,
        helperText: `${docs.length} document(s) already extracted.`,
      };
    }
    return {
      stageId,
      primaryLabel: extracting ? 'Extracting…' : 'Extract documents',
      action: 'run_extraction',
      disabled: stagedFileCount === 0 || extracting,
      helperText:
        stagedFileCount === 0
          ? 'Load demo PDFs or drop PDFs to run extraction.'
          : `${stagedFileCount} PDF(s) staged in memory and ready for extraction.`,
    };
  }

  if (stageId === 'extract' || stageId === 'validate') {
    if (gate.noRelevantDocsExtracted && fields.length === 0) {
      return {
        stageId,
        primaryLabel: 'Go to Upload PDFs',
        action: 'go_to_upload',
        disabled: false,
        helperText:
          'Uploaded document(s) were rejected as irrelevant. Upload a supported payment recovery PDF first.',
      };
    }

    if (fields.length === 0 && gate.uncertainCount === 0) {
      return {
        stageId,
        primaryLabel: 'Go to Upload PDFs',
        action: 'go_to_upload',
        disabled: false,
        helperText: 'Upload and extract PDFs first to populate evidence fields.',
      };
    }

    const n = gate.awaitingConfirmCount;
    const k = gate.needsReviewCount;

    if (gate.uncertainCount > 0 && n === 0 && k === 0) {
      return {
        stageId,
        primaryLabel: 'Go to Upload / Replace',
        action: 'go_to_upload',
        disabled: false,
        helperText: gate.gateMessage,
      };
    }

    if (caseCheck.hasBlockingMismatch) {
      return {
        stageId,
        primaryLabel: 'Confirm & continue (resolve mismatch)',
        action: 'focus_case_details_check',
        disabled: false,
        helperText:
          'Blocked until you resolve the amber Case details mismatch at the top of this step.',
      };
    }

    if (n > 0) {
      return {
        stageId,
        primaryLabel: `Confirm ${n} verified field${n === 1 ? '' : 's'} & continue`,
        action: 'confirm_verified_and_continue',
        disabled: false,
        helperText:
          k > 0
            ? `Confirms only evidence-verified fields; ${k} Needs-review field(s) remain for manual check.`
            : 'Confirms all evidence-verified fields and advances to Reconcile.',
      };
    }

    if (k > 0) {
      return {
        stageId,
        primaryLabel: `Resolve ${k} field(s) to continue`,
        action: 'focus_first_needs_review',
        disabled: false,
        helperText: 'Jumps directly to the first field needing your review.',
      };
    }

    return {
      stageId,
      primaryLabel: 'Continue to Reconcile',
      action: 'proceed_reconcile',
      disabled: false,
      helperText: 'All extracted fields verified or explicitly handled.',
    };
  }

  if (stageId === 'reconcile') {
    const pendingDiscs = (caseRecord.reconciliation?.discrepancies || []).filter(
      (d) => d.decision === 'pending'
    );
    const totalPendingVariance = pendingDiscs.reduce(
      (sum, d) => sum + (d.variancePaise || 0),
      0
    );

    if (gate.blocked) {
      const pendingFieldCount =
        gate.needsReviewCount + gate.awaitingConfirmCount;
      return {
        stageId,
        primaryLabel: `Resolve ${pendingFieldCount} field(s) to continue`,
        action: 'go_to_validate',
        disabled: false,
        helperText: gate.gateMessage,
      };
    }

    if (pendingDiscs.length > 0) {
      return {
        stageId,
        primaryLabel:
          totalPendingVariance > 0
            ? `Decide on the ${formatINR(totalPendingVariance)} difference`
            : 'Review open discrepancy',
        action: 'scroll_to_decision',
        disabled: false,
        helperText: 'Pick Confirm, Dispute, or Ignore to unlock the report stage.',
      };
    }

    return {
      stageId,
      primaryLabel: 'Continue to report',
      action: 'proceed_review',
      disabled: false,
      helperText: 'All reconciliation checks reviewed.',
    };
  }

  return {
    stageId: 'review',
    primaryLabel: 'Print / Save as PDF',
    action: 'print_report',
    disabled: false,
    helperText: caseRecord.draftApproved
      ? 'Reminder draft approved by you (never sent automatically).'
      : 'Review report, fetch official guidance if needed, or approve your reminder draft.',
  };
}
