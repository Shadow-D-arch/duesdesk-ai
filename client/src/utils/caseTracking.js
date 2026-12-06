import { z } from 'zod';
import { CASE_STATUSES } from '@shared/constants/caseStatuses.js';
import { formatINR } from '@shared/constants/money.js';
import { createSchemas } from '@shared/schemas/createSchemas.js';
import {
  ALLOWED_FOLLOWUP_CHANNELS,
  MAX_FREE_TEXT_LENGTH,
  MIN_DATE_ISO,
  validateCalendarDate,
  validateFollowUpDates,
  validateFreeText,
  validatePaymentReference,
  validateRupeeAmountInput,
} from '@shared/schemas/inputValidation.js';
import { getValidationGateState } from './extractionStatus.js';
import { addDaysLocalISO, nowLocalTimestamp, todayLocalISO } from './localDate.js';

const { StoredCaseRecordSchema } = createSchemas(z);
const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function stripDangerousKeys(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => stripDangerousKeys(entry));
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
      clean[k] = stripDangerousKeys(v);
    }
    return clean;
  }
  return value;
}

export function safeJsonParse(rawJson) {
  const parsed = JSON.parse(rawJson, (key, value) => {
    if (FORBIDDEN_PROTO_KEYS.has(key)) return undefined;
    return value;
  });
  return stripDangerousKeys(parsed);
}

export const CASE_STORAGE_KEY = 'duesdesk.cases.v1';
export const CASE_BACKUP_KEY = 'duesdesk.cases.v1.backup';
export const CURRENT_SCHEMA_VERSION = 2;

export const FOLLOW_UP_CHANNELS = ALLOWED_FOLLOWUP_CHANNELS;

export const SUPPLIER_REGISTRATION_STATUSES = {
  NOT_CONFIRMED: 'not_confirmed',
  CONFIRMED_MICRO_OR_SMALL: 'user_confirms_registered_micro_or_small',
  NOT_APPLICABLE: 'not_applicable',
};

const VALID_REGISTRATION_STATUSES = new Set(
  Object.values(SUPPLIER_REGISTRATION_STATUSES)
);

export const STATUS_TRANSITIONS = {
  Draft: ['Documents uploaded', 'Under review', 'Awaiting payment', 'Closed'],
  'Documents uploaded': [
    'Under review',
    'Awaiting payment',
    'Follow-up required',
    'Partially paid',
    'Paid',
    'Closed',
  ],
  'Under review': [
    'Awaiting payment',
    'Follow-up required',
    'Partially paid',
    'Paid',
    'Closed',
  ],
  'Awaiting payment': [
    'Under review',
    'Follow-up required',
    'Partially paid',
    'Paid',
    'Closed',
  ],
  'Follow-up required': [
    'Under review',
    'Awaiting payment',
    'Partially paid',
    'Paid',
    'Closed',
  ],
  'Partially paid': ['Under review', 'Follow-up required', 'Paid', 'Closed'],
  Paid: ['Closed', 'Under review'],
  Closed: ['Under review', 'Awaiting payment'],
};

export function isLegalStatusTransition(fromStatus, toStatus) {
  if (!CASE_STATUSES.includes(toStatus)) return false;
  if (fromStatus === toStatus) return true;
  return (STATUS_TRANSITIONS[fromStatus] || []).includes(toStatus);
}

export function getLegalNextStatuses(currentStatus) {
  const allowed = STATUS_TRANSITIONS[currentStatus] || CASE_STATUSES;
  const set = new Set([currentStatus, ...allowed]);
  return CASE_STATUSES.filter((st) => set.has(st));
}

/**
 * Priority order:
 * Closed / Paid (manual or settled) > Partially paid > Follow-up required (overdue per LOCAL date)
 * > Under review (undecided discrepancy or needs-review fields) > Awaiting payment
 * > Documents uploaded > Draft.
 */
export function deriveSuggestedStatus(caseRecord, today = todayLocalISO()) {
  if (!caseRecord) return 'Draft';

  const docs = caseRecord.documents || [];
  const payments = caseRecord.payments || [];
  const totalPaidPaise =
    caseRecord.financials?.totalPaidPaise ??
    payments.reduce((sum, p) => sum + (p.amountPaise || 0), 0);
  const invoiceTotalPaise =
    caseRecord.financials?.invoiceTotalPaise ?? caseRecord.invoiceTotalPaise ?? null;
  const invoiceBalanceClaimedPaise =
    caseRecord.financials?.invoiceBalanceClaimedPaise ??
    (invoiceTotalPaise !== null ? Math.max(invoiceTotalPaise - totalPaidPaise, 0) : null);
  const isOverpaid =
    caseRecord.financials?.isOverpaid ??
    (invoiceTotalPaise !== null ? totalPaidPaise > invoiceTotalPaise : false);

  if (caseRecord.status === 'Closed') return 'Closed';
  if (
    caseRecord.status === 'Paid' ||
    (invoiceTotalPaise !== null &&
      invoiceTotalPaise > 0 &&
      invoiceBalanceClaimedPaise === 0 &&
      !isOverpaid)
  ) {
    return 'Paid';
  }

  if (totalPaidPaise > 0 && (invoiceBalanceClaimedPaise === null || invoiceBalanceClaimedPaise > 0)) {
    return 'Partially paid';
  }

  const validDueDate = validateCalendarDate(caseRecord.dueDate, { required: false }).value;
  const validNextFollowUp = validateCalendarDate(caseRecord.nextFollowUpDate, {
    required: false,
  }).value;
  const dueOverdue = Boolean(validDueDate && validDueDate < today);
  const followUpOverdue = Boolean(validNextFollowUp && validNextFollowUp < today);
  if ((dueOverdue || followUpOverdue) && (invoiceBalanceClaimedPaise === null || invoiceBalanceClaimedPaise > 0)) {
    return 'Follow-up required';
  }

  const discrepancies =
    caseRecord.reconciliation?.discrepancies || caseRecord.discrepancies || [];
  const hasUndecidedDiscrepancy = discrepancies.some((d) => d.decision === 'pending');
  const gate = getValidationGateState(caseRecord);
  const missingInvoiceDue = docs.some((d) => d.type === 'invoice') && !caseRecord.dueDate;
  if (hasUndecidedDiscrepancy || gate.needsReviewCount > 0 || missingInvoiceDue) {
    return 'Under review';
  }

  if (docs.length > 0) {
    const hasProcessedFields = (caseRecord.extractedFields || []).length > 0;
    if (hasProcessedFields || (invoiceTotalPaise !== null && invoiceTotalPaise > 0)) {
      return 'Awaiting payment';
    }
    return 'Documents uploaded';
  }

  return 'Draft';
}

export function inferPaymentOrigin(payment, caseRecord) {
  if (payment?.origin === 'document-verified' || payment?.origin === 'user-recorded') {
    const matchedDoc = (caseRecord?.documents || []).find(
      (d) =>
        d.type === 'payment_proof' &&
        (d.code === payment.reference || d.paymentReference === payment.reference)
    );
    return {
      origin: payment.origin,
      sourceDoc:
        payment.sourceDoc ||
        (payment.origin === 'document-verified'
          ? matchedDoc?.fileName || matchedDoc?.code || 'Payment Proof'
          : payment.note
            ? `Manual entry (${payment.note})`
            : 'Manual user entry'),
    };
  }

  const refLower = String(payment?.reference || '').trim().toLowerCase();
  const matchedDoc = (caseRecord?.documents || []).find(
    (d) =>
      d.type === 'payment_proof' &&
      (String(d.code || '').trim().toLowerCase() === refLower ||
        String(d.paymentReference || '').trim().toLowerCase() === refLower)
  );
  if (matchedDoc || /extracted payment proof/i.test(String(payment?.channel || ''))) {
    return {
      origin: 'document-verified',
      sourceDoc: matchedDoc?.fileName || matchedDoc?.code || 'Extracted Payment Proof',
    };
  }

  return {
    origin: 'user-recorded',
    sourceDoc: payment?.note ? `Manual entry (${payment.note})` : 'Manual user entry',
  };
}

export function collectPaymentReferenceMatches(caseRecord, rawReference) {
  const normalized = String(rawReference || '').trim().toLowerCase();
  if (!normalized) return [];

  const matches = [];
  for (const payment of caseRecord?.payments || []) {
    if (String(payment.reference || '').trim().toLowerCase() === normalized) {
      const { origin } = inferPaymentOrigin(payment, caseRecord);
      matches.push({
        source: origin,
        label: `${payment.reference} (${origin}, ${formatINR(payment.amountPaise)} on ${payment.date})`,
      });
    }
  }

  for (const doc of caseRecord?.documents || []) {
    if (doc.type !== 'payment_proof') continue;
    const codeMatch = String(doc.code || '').trim().toLowerCase() === normalized;
    const refMatch = String(doc.paymentReference || '').trim().toLowerCase() === normalized;
    if ((codeMatch || refMatch) && !matches.some((m) => m.source === 'document-verified')) {
      matches.push({
        source: 'document-verified',
        label: `${doc.code || doc.paymentReference} (document-verified artifact ${doc.fileName || doc.code})`,
      });
    }
  }

  return matches;
}

export function validatePaymentInput(input, caseRecord, today = todayLocalISO()) {
  const refCheck = validatePaymentReference(String(input?.reference ?? ''));
  if (!refCheck.valid) {
    return {
      valid: false,
      error: refCheck.error,
      amountPaise: null,
      duplicateWarning: null,
      earlyDateWarning: null,
      overpaymentWarning: null,
    };
  }
  const reference = refCheck.value;

  const amountCheck = validateRupeeAmountInput(input?.amount, {
    label: 'Payment amount',
  });
  if (!amountCheck.valid) {
    return {
      valid: false,
      error: amountCheck.error,
      amountPaise: null,
      duplicateWarning: null,
      earlyDateWarning: null,
      overpaymentWarning: null,
    };
  }
  const amountPaise = amountCheck.paise;

  const dateCheck = validateCalendarDate(String(input?.date ?? '').trim(), {
    required: true,
    minDate: MIN_DATE_ISO,
    maxDate: today,
    label: 'Payment date',
  });
  if (!dateCheck.valid) {
    const rawDate = String(input?.date ?? '').trim();
    const errMsg =
      rawDate > today && validateCalendarDate(rawDate, { required: true }).valid
        ? `Payment date (${rawDate}) cannot be in the future beyond today (${today}).`
        : dateCheck.error;
    return {
      valid: false,
      error: errMsg,
      amountPaise: null,
      duplicateWarning: null,
      earlyDateWarning: null,
      overpaymentWarning: null,
    };
  }
  const date = dateCheck.value;

  const noteCheck = validateFreeText(input?.note || '', {
    required: false,
    maxLength: MAX_FREE_TEXT_LENGTH,
    label: 'Payment note',
  });
  if (!noteCheck.valid) {
    return {
      valid: false,
      error: noteCheck.error,
      amountPaise: null,
      duplicateWarning: null,
      earlyDateWarning: null,
      overpaymentWarning: null,
    };
  }
  const note = noteCheck.value;
  const channel = String(input?.channel || 'NEFT').trim() || 'NEFT';

  const dupMatches = collectPaymentReferenceMatches(caseRecord, reference);
  const duplicateWarning =
    dupMatches.length > 0
      ? `Duplicate reference warning: "${reference}" already exists (${dupMatches.map((m) => m.label).join('; ')}). Confirm if intentional.`
      : null;

  const validInvoiceDate = validateCalendarDate(caseRecord?.invoiceDate, {
    required: false,
  }).value;
  const earlyDateWarning =
    validInvoiceDate && date < validInvoiceDate
      ? `Payment date (${date}) is earlier than the invoice date (${validInvoiceDate}). Confirm if this advance payment is intentional.`
      : null;

  const existingPaid = (caseRecord?.payments || []).reduce(
    (sum, p) => sum + (p.amountPaise || 0),
    0
  );
  const invoiceTotal = caseRecord?.invoiceTotalPaise ?? null;
  const projectedTotal = existingPaid + amountPaise;
  const overpaymentWarning =
    invoiceTotal !== null && projectedTotal > invoiceTotal
      ? `Overpayment flag: recording ${formatINR(amountPaise)} brings verified credits to ${formatINR(projectedTotal)}, exceeding invoice total ${formatINR(invoiceTotal)} by ${formatINR(projectedTotal - invoiceTotal)}.`
      : null;

  return {
    valid: true,
    error: null,
    payment: {
      reference,
      date,
      channel,
      note,
      amountPaise,
      origin: 'user-recorded',
      sourceDoc: note ? `Manual entry (${note})` : 'Manual user entry',
    },
    duplicateWarning,
    earlyDateWarning,
    overpaymentWarning,
  };
}

export function validateFollowUpInput(input, caseRecord, today = todayLocalISO()) {
  const channel = String(input?.channel || '').trim();
  if (!ALLOWED_FOLLOWUP_CHANNELS.includes(channel)) {
    return {
      valid: false,
      error: 'Select a valid follow-up channel from the list.',
      followUp: null,
    };
  }

  const outcomeCheck = validateFreeText(input?.outcome || '', {
    required: false,
    maxLength: MAX_FREE_TEXT_LENGTH,
    label: 'Outcome',
  });
  if (!outcomeCheck.valid) {
    return { valid: false, error: outcomeCheck.error, followUp: null };
  }

  const noteCheck = validateFreeText(input?.note || '', {
    required: false,
    maxLength: MAX_FREE_TEXT_LENGTH,
    label: 'Follow-up note',
  });
  if (!noteCheck.valid) {
    return { valid: false, error: noteCheck.error, followUp: null };
  }

  if (!outcomeCheck.value && !noteCheck.value) {
    return {
      valid: false,
      error: 'Enter an outcome or note for this follow-up entry.',
      followUp: null,
    };
  }

  const datesCheck = validateFollowUpDates({
    followUpDate: input?.date,
    nextFollowUpDate: input?.nextFollowUpDate,
    invoiceDate: caseRecord?.invoiceDate || null,
    createdAtDate: caseRecord?.createdAt || null,
    today,
  });
  if (!datesCheck.valid) {
    return { valid: false, error: datesCheck.error, followUp: null };
  }

  return {
    valid: true,
    error: null,
    followUp: {
      date: datesCheck.followUpDate,
      channel,
      outcome: outcomeCheck.value || 'Logged',
      note: noteCheck.value,
      nextFollowUpDate: datesCheck.nextFollowUpDate,
    },
  };
}

export function defaultNextFollowUpDate(caseRecord, today = todayLocalISO()) {
  const interval = Number.isInteger(caseRecord?.reminderIntervalDays)
    ? caseRecord.reminderIntervalDays
    : 7;
  return addDaysLocalISO(today, Math.max(1, interval));
}

export function derivePendingActions(cases, today = todayLocalISO()) {
  const actions = [];

  for (const item of cases || []) {
    if (item.status === 'Closed' || item.status === 'Paid') continue;

    const invoiceBalance = item.financials?.invoiceBalanceClaimedPaise ?? item.invoiceTotalPaise ?? 0;
    const totalPaid = item.financials?.totalPaidPaise ?? 0;
    const discrepancies = item.reconciliation?.discrepancies || [];
    const variancePendingDisc = discrepancies.find(
      (d) => d.decision === 'pending' && (d.variancePaise || 0) > 0
    );
    const missingCount = item.evidence?.missing?.length || 0;
    const overdueFollowUp = Boolean(item.nextFollowUpDate && item.nextFollowUpDate < today);
    const overdueInvoice = Boolean(item.dueDate && item.dueDate < today && invoiceBalance > 0);
    let emittedForCase = false;

    if (overdueFollowUp || overdueInvoice) {
      const reason = overdueFollowUp
        ? `Follow-up overdue (scheduled ${item.nextFollowUpDate})`
        : `Invoice due date passed (${item.dueDate})`;
      actions.push({
        id: `act-overdue-${item.id}`,
        caseId: item.id,
        title: `${item.invoiceRef}: Overdue action (${formatINR(invoiceBalance)})`,
        meta: `${item.buyerName} · ${reason}`,
        kind: 'followup',
        targetStage: 'review',
      });
      emittedForCase = true;
    }

    if (variancePendingDisc || (item.financials?.discrepancyUnderReviewPaise || 0) > 0) {
      actions.push({
        id: `act-disc-${item.id}`,
        caseId: item.id,
        title: `${item.invoiceRef}: Resolve ${formatINR(item.financials?.discrepancyUnderReviewPaise || variancePendingDisc?.variancePaise || 0)} discrepancy`,
        meta: `${item.buyerName} · Needs human decision`,
        kind: 'discrepancy',
        targetStage: 'reconcile',
      });
      emittedForCase = true;
    }

    if (!item.dueDate || missingCount > 0) {
      actions.push({
        id: `act-ev-${item.id}`,
        caseId: item.id,
        title: `${item.invoiceRef}: ${!item.dueDate ? 'Missing due date / evidence' : 'Missing evidence'}`,
        meta: `${missingCount} gap(s) flagged — never guessed`,
        kind: 'evidence',
        targetStage: (item.documents || []).length > 0 ? 'validate' : 'upload',
      });
      emittedForCase = true;
    }

    if (!emittedForCase && totalPaid > 0 && invoiceBalance > 0) {
      actions.push({
        id: `act-partial-${item.id}`,
        caseId: item.id,
        title: `${item.invoiceRef}: Partially paid — ${formatINR(invoiceBalance)} balance open`,
        meta: `${item.buyerName} · Next follow-up: ${item.nextFollowUpDate || 'Unscheduled'}`,
        kind: 'followup',
        targetStage: 'review',
      });
      emittedForCase = true;
    }

    if (!emittedForCase && (item.nextFollowUpDate || item.status === 'Follow-up required')) {
      actions.push({
        id: `act-fu-${item.id}`,
        caseId: item.id,
        title: `${item.invoiceRef}: Scheduled follow-up (${formatINR(invoiceBalance)})`,
        meta: `Scheduled: ${item.nextFollowUpDate || 'Pending review'} · Interval ${item.reminderIntervalDays}d`,
        kind: 'followup',
        targetStage: 'review',
      });
    }
  }

  return actions;
}

export function normalizeCaseRecordForV2(caseRecord) {
  if (!caseRecord || typeof caseRecord !== 'object' || !caseRecord.id) {
    throw new Error('Invalid case record encountered during v2 normalization.');
  }

  const normalizedPayments = (caseRecord.payments || []).map((p) => {
    const inferred = inferPaymentOrigin(p, caseRecord);
    return {
      ...p,
      note: p.note || '',
      origin: inferred.origin,
      sourceDoc: inferred.sourceDoc,
    };
  });

  const supplierRegistrationStatus = VALID_REGISTRATION_STATUSES.has(
    caseRecord.supplierRegistrationStatus
  )
    ? caseRecord.supplierRegistrationStatus
    : SUPPLIER_REGISTRATION_STATUSES.NOT_CONFIRMED;

  return {
    ...caseRecord,
    payments: normalizedPayments,
    followUps: Array.isArray(caseRecord.followUps) ? caseRecord.followUps : [],
    supplierRegistrationStatus,
    guidance: caseRecord.guidance ?? null,
    reminderAmountChoice: caseRecord.reminderAmountChoice ?? null,
    reminderDraftEdited: Boolean(caseRecord.reminderDraftEdited),
    reminderDraftStale: Boolean(caseRecord.reminderDraftStale),
    draftApproved: Boolean(caseRecord.draftApproved),
    draftApprovedAt: caseRecord.draftApprovedAt || null,
    statusNote: caseRecord.statusNote || '',
  };
}

/**
 * Safely migrates persisted cases from v1 to v2:
 * 1. Copies raw v1 JSON to duesdesk.cases.v1.backup BEFORE modifying duesdesk.cases.v1.
 * 2. If migration fails, keeps duesdesk.cases.v1 untouched and returns a visible warning.
 */
export function migrateCasesPayload({
  rawJson,
  storage,
  seedCasesFactory,
  migrateCaseFn = normalizeCaseRecordForV2,
  now = new Date(),
}) {
  if (!rawJson) {
    const seeded = seedCasesFactory().map(normalizeCaseRecordForV2);
    const payload = {
      version: CURRENT_SCHEMA_VERSION,
      updatedAt: nowLocalTimestamp(now),
      cases: seeded,
    };
    storage.setItem(CASE_STORAGE_KEY, JSON.stringify(payload));
    return { cases: seeded, warning: null, migrated: false, migrationFailed: false };
  }

  let parsed;
  try {
    parsed = safeJsonParse(rawJson);
  } catch {
    const seeded = seedCasesFactory().map(normalizeCaseRecordForV2);
    storage.setItem(CASE_BACKUP_KEY, rawJson);
    storage.setItem(
      CASE_STORAGE_KEY,
      JSON.stringify({
        version: CURRENT_SCHEMA_VERSION,
        updatedAt: nowLocalTimestamp(now),
        cases: seeded,
      })
    );
    return {
      cases: seeded,
      warning: 'Stored cases JSON was corrupted; original value copied to duesdesk.cases.v1.backup.',
      migrated: false,
      migrationFailed: true,
    };
  }

  if (parsed && parsed.version === CURRENT_SCHEMA_VERSION && Array.isArray(parsed.cases)) {
    const validCases = [];
    let skippedCorrupt = 0;

    for (const rawItem of parsed.cases) {
      const check = StoredCaseRecordSchema.safeParse(rawItem);
      if (!check.success) {
        skippedCorrupt += 1;
        continue;
      }
      try {
        validCases.push(normalizeCaseRecordForV2(check.data));
      } catch {
        skippedCorrupt += 1;
      }
    }

    return {
      cases: validCases,
      warning:
        skippedCorrupt > 0
          ? `Skipped ${skippedCorrupt} corrupted case record(s) from browser storage.`
          : null,
      migrated: false,
      migrationFailed: false,
    };
  }

  // Copy raw v1 JSON to backup key BEFORE attempting migration write
  storage.setItem(CASE_BACKUP_KEY, rawJson);

  try {
    if (!parsed || !Array.isArray(parsed.cases)) {
      throw new Error('Malformed v1 case array.');
    }

    const usingCustomMigrator = migrateCaseFn !== normalizeCaseRecordForV2;
    const migratedCases = [];
    let skippedCorrupt = 0;

    for (const rawItem of parsed.cases) {
      if (usingCustomMigrator) {
        migratedCases.push(migrateCaseFn(rawItem));
      } else {
        const check = StoredCaseRecordSchema.safeParse(rawItem);
        if (!check.success) {
          skippedCorrupt += 1;
          continue;
        }
        migratedCases.push(migrateCaseFn(check.data));
      }
    }

    const v2Payload = {
      version: CURRENT_SCHEMA_VERSION,
      updatedAt: nowLocalTimestamp(now),
      cases: migratedCases,
    };
    storage.setItem(CASE_STORAGE_KEY, JSON.stringify(v2Payload));
    return {
      cases: migratedCases,
      warning:
        skippedCorrupt > 0
          ? `Skipped ${skippedCorrupt} corrupted case record(s) during storage migration.`
          : null,
      migrated: true,
      migrationFailed: false,
    };
  } catch (err) {
    // Keep v1 untouched in duesdesk.cases.v1 on failure
    const fallbackCases = Array.isArray(parsed?.cases)
      ? parsed.cases
      : seedCasesFactory();
    return {
      cases: fallbackCases,
      warning: `Case storage migration to v2 failed (${err.message}); original v1 data was kept untouched and backed up to ${CASE_BACKUP_KEY}.`,
      migrated: false,
      migrationFailed: true,
    };
  }
}
