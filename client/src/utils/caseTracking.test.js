import { describe, expect, it } from 'vitest';
import { calculateCaseFinancials } from '@shared/engines/calculationEngine.js';
import { checkCaseEvidence } from '@shared/engines/evidenceChecker.js';
import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import {
  createInitialSeedCases,
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../data/syntheticCases.js';
import {
  CASE_BACKUP_KEY,
  CASE_STORAGE_KEY,
  CURRENT_SCHEMA_VERSION,
  defaultNextFollowUpDate,
  derivePendingActions,
  deriveSuggestedStatus,
  inferPaymentOrigin,
  isLegalStatusTransition,
  migrateCasesPayload,
  normalizeCaseRecordForV2,
  SUPPLIER_REGISTRATION_STATUSES,
  validatePaymentInput,
} from './caseTracking.js';

function enrich(c) {
  const reconciliation = reconcileCaseDocuments(c);
  const evidence = checkCaseEvidence(c, reconciliation);
  return {
    ...c,
    reconciliation,
    financials: reconciliation.financials,
    evidence,
  };
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, v),
    snapshot: () => Object.fromEntries(map.entries()),
  };
}

describe('caseTracking — payments, transitions, follow-ups, pending actions, migration', () => {
  it('validates payment input, parses paise, rejects future date, warns on duplicate proof refs and overpayments', () => {
    const caseB = enrich(createSyntheticCaseB());

    // Valid payment on local today
    const ok = validatePaymentInput(
      { reference: 'UTR-905100', amount: '50,000', date: '2026-12-06', channel: 'NEFT', note: '2nd tranche' },
      caseB,
      '2026-12-06'
    );
    expect(ok.valid).toBe(true);
    expect(ok.payment.amountPaise).toBe(5000000);
    expect(ok.payment.origin).toBe('user-recorded');
    expect(ok.duplicateWarning).toBeNull();
    expect(ok.overpaymentWarning).toBeNull();

    // Future date rejected
    const future = validatePaymentInput(
      { reference: 'UTR-905101', amount: '10000', date: '2026-12-07', channel: 'NEFT' },
      caseB,
      '2026-12-06'
    );
    expect(future.valid).toBe(false);
    expect(future.error).toMatch(/future/i);

    // Duplicate reference against document-verified UTR-904821 triggers warning
    const dup = validatePaymentInput(
      { reference: 'utr-904821', amount: '50000', date: '2026-12-06', channel: 'NEFT' },
      caseB,
      '2026-12-06'
    );
    expect(dup.valid).toBe(true);
    expect(dup.duplicateWarning).toMatch(/document-verified/i);

    // Overpayment triggers explicit warning banner text and clamps in engine
    const over = validatePaymentInput(
      { reference: 'UTR-999', amount: '1,80,000', date: '2026-12-06', channel: 'RTGS' },
      caseB,
      '2026-12-06'
    );
    expect(over.valid).toBe(true);
    expect(over.overpaymentWarning).toMatch(/Overpayment flag/i);

    const calcAfterOver = calculateCaseFinancials({
      poTotalPaise: caseB.poTotalPaise,
      invoiceTotalPaise: caseB.invoiceTotalPaise,
      deliveryTotalPaise: caseB.deliveryTotalPaise,
      payments: [...caseB.payments, over.payment],
    });
    expect(calcAfterOver.invoiceBalanceClaimedPaise).toBe(0);
    expect(calcAfterOver.isOverpaid).toBe(true);
    expect(calcAfterOver.overpaymentPaise).toBe(3000000);
  });

  it('tags document-verified vs user-recorded payment origin cleanly', () => {
    const caseB = createSyntheticCaseB();
    expect(inferPaymentOrigin(caseB.payments[0], caseB)).toEqual({
      origin: 'document-verified',
      sourceDoc: 'HDFC-UTR-904821.pdf',
    });
    expect(
      inferPaymentOrigin({ reference: 'UTR-NEW', note: 'NEFT credit' }, caseB).origin
    ).toBe('user-recorded');
  });

  it('enforces legal status transitions and Amendment 5 deriveSuggestedStatus priority order', () => {
    expect(isLegalStatusTransition('Draft', 'Paid')).toBe(false);
    expect(isLegalStatusTransition('Awaiting payment', 'Partially paid')).toBe(true);
    expect(isLegalStatusTransition('Partially paid', 'Paid')).toBe(true);

    const caseB = enrich(createSyntheticCaseB());
    // Case B has ₹50,000 paid -> Partially paid takes priority over Follow-up required / Under review
    expect(deriveSuggestedStatus(caseB, '2026-12-06')).toBe('Partially paid');

    // Once full remaining balance paid -> Paid
    const settled = enrich({
      ...createSyntheticCaseB(),
      payments: [
        ...createSyntheticCaseB().payments,
        { id: 'p2', reference: 'UTR-2', date: '2026-12-06', channel: 'NEFT', amountPaise: 15000000 },
      ],
    });
    expect(deriveSuggestedStatus(settled, '2026-12-06')).toBe('Paid');

    // Manual Closed beats Paid/Partially paid
    expect(deriveSuggestedStatus({ ...caseB, status: 'Closed' }, '2026-12-06')).toBe('Closed');

    // Overdue local date beats Under review when unpaid
    const overdueCaseA = enrich(createSyntheticCaseA()); // due 2026-12-03, nextFollowUp 2026-12-04
    expect(deriveSuggestedStatus(overdueCaseA, '2026-12-06')).toBe('Follow-up required');

    // Case C unpaid with no due date / pending fields -> Under review
    const caseC = enrich(createSyntheticCaseC());
    expect(deriveSuggestedStatus(caseC, '2026-12-06')).toBe('Under review');
  });

  it('computes next follow-up default from local date + reminderIntervalDays and derives Pending Actions', () => {
    const caseB = enrich(createSyntheticCaseB()); // interval = 5
    expect(defaultNextFollowUpDate(caseB, '2026-12-06')).toBe('2026-12-11');

    const caseA = enrich(createSyntheticCaseA()); // nextFollowUpDate '2026-12-04' < '2026-12-06'
    const caseC = enrich(createSyntheticCaseC()); // missing due date & challan
    const actions = derivePendingActions([caseA, caseB, caseC], '2026-12-06');

    const aAction = actions.find((a) => a.caseId === caseA.id);
    expect(aAction.title).toMatch(/Overdue action/);
    expect(aAction.targetStage).toBe('review');

    const bActions = actions.filter((a) => a.caseId === caseB.id);
    expect(bActions.some((a) => a.targetStage === 'review' && /Overdue/.test(a.title))).toBe(true);
    expect(bActions.some((a) => a.targetStage === 'reconcile' && /discrepancy/.test(a.title))).toBe(true);

    const cAction = actions.find((a) => a.caseId === caseC.id);
    expect(cAction.title).toMatch(/Missing due date/);
    expect(cAction.targetStage).toBe('validate');
  });

  it('migrates v1 localStorage to v2 after writing backup, keeping custom & synthetic cases safe', () => {
    const customUserCase = {
      id: 'case-user-1',
      title: 'Custom Buyer · INV-CUSTOM-1',
      buyerName: 'Custom Buyer',
      buyerEmail: 'ap@custom.example',
      supplierName: 'My Supplier',
      invoiceRef: 'INV-CUSTOM-1',
      invoiceDate: '2026-12-01',
      dueDate: '2026-12-15',
      paymentTerms: '14 days',
      reminderIntervalDays: 7,
      nextFollowUpDate: '2026-12-15',
      status: 'Draft',
      activeStage: 'upload',
      poTotalPaise: null,
      invoiceTotalPaise: 5000000,
      deliveryTotalPaise: null,
      documents: [],
      extractedFields: [],
      payments: [],
      discrepancies: [],
      reminderDraft: '',
      draftApproved: false,
      timeline: [],
    };
    const v1Raw = JSON.stringify({
      version: 1,
      updatedAt: '2026-12-05T18:00:00.000Z',
      cases: [customUserCase, ...createInitialSeedCases()],
    });
    const storage = createMemoryStorage({ [CASE_STORAGE_KEY]: v1Raw });

    const res = migrateCasesPayload({
      rawJson: v1Raw,
      storage,
      seedCasesFactory: createInitialSeedCases,
    });

    expect(res.migrated).toBe(true);
    expect(res.migrationFailed).toBe(false);
    expect(res.warning).toBeNull();
    expect(storage.getItem(CASE_BACKUP_KEY)).toBe(v1Raw);

    const written = JSON.parse(storage.getItem(CASE_STORAGE_KEY));
    expect(written.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(written.cases.some((c) => c.id === 'case-user-1')).toBe(true);
    expect(written.cases.find((c) => c.id === 'case-user-1').supplierRegistrationStatus).toBe(
      SUPPLIER_REGISTRATION_STATUSES.NOT_CONFIRMED
    );
    expect(written.cases.find((c) => c.id === 'case-syn-b').payments[0].origin).toBe(
      'document-verified'
    );
    expect(
      normalizeCaseRecordForV2({
        ...customUserCase,
        supplierRegistrationStatus: SUPPLIER_REGISTRATION_STATUSES.CONFIRMED_MICRO_OR_SMALL,
      }).supplierRegistrationStatus
    ).toBe(SUPPLIER_REGISTRATION_STATUSES.CONFIRMED_MICRO_OR_SMALL);
  });

  it('keeps v1 untouched and surfaces a visible warning if v1->v2 migration throws', () => {
    const v1Raw = JSON.stringify({
      version: 1,
      updatedAt: '2026-12-05T18:00:00.000Z',
      cases: createInitialSeedCases(),
    });
    const storage = createMemoryStorage({ [CASE_STORAGE_KEY]: v1Raw });

    const res = migrateCasesPayload({
      rawJson: v1Raw,
      storage,
      seedCasesFactory: createInitialSeedCases,
      migrateCaseFn: () => {
        throw new Error('Simulated migration write crash');
      },
    });

    expect(res.migrated).toBe(false);
    expect(res.migrationFailed).toBe(true);
    expect(res.warning).toMatch(/Simulated migration write crash/);
    // Backup must still be saved AND raw v1 key must stay completely untouched!
    expect(storage.getItem(CASE_BACKUP_KEY)).toBe(v1Raw);
    expect(storage.getItem(CASE_STORAGE_KEY)).toBe(v1Raw);
  });
});
