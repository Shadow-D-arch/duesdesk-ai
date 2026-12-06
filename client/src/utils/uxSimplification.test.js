import { describe, expect, it } from 'vitest';
import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import { checkCaseEvidence } from '@shared/engines/evidenceChecker.js';
import { CreateCaseInputSchema } from '../schemas/index.js';
import {
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../data/syntheticCases.js';
import { resolveDevMode } from './devMode.js';
import { getValidationGateState, isNotPresentField } from './extractionStatus.js';
import { buildRecoveryReportModel } from './recoveryReport.js';
import {
  CASE_FILTER_GROUPS,
  deriveConcisePendingActions,
  filterCasesByGroup,
  getStageProgressState,
  getStickyActionBarState,
  syncDatesFromVerifiedInvoiceFields,
} from './workspaceActions.js';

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

function makeMemorySessionStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

describe('UX Simplification — filters, gates, sticky bar, ?dev=1 & date propagation', () => {
  it('groups workflow statuses into All, Needs attention, Open, and Done without changing stored statuses', () => {
    const cases = [
      { id: 'c1', status: 'Draft' },
      { id: 'c2', status: 'Documents uploaded' },
      { id: 'c3', status: 'Under review' },
      { id: 'c4', status: 'Awaiting payment' },
      { id: 'c5', status: 'Follow-up required' },
      { id: 'c6', status: 'Partially paid' },
      { id: 'c7', status: 'Paid' },
      { id: 'c8', status: 'Closed' },
    ];

    expect(CASE_FILTER_GROUPS.map((g) => g.id)).toEqual([
      'All',
      'Needs attention',
      'Open',
      'Done',
    ]);
    expect(filterCasesByGroup(cases, 'All')).toHaveLength(8);
    expect(filterCasesByGroup(cases, 'Needs attention').map((c) => c.id)).toEqual([
      'c3',
      'c4',
      'c5',
    ]);
    expect(filterCasesByGroup(cases, 'Open').map((c) => c.id)).toEqual([
      'c1',
      'c2',
      'c6',
    ]);
    expect(filterCasesByGroup(cases, 'Done').map((c) => c.id)).toEqual([
      'c7',
      'c8',
    ]);
    expect(cases.map((c) => c.status)).toEqual([
      'Draft',
      'Documents uploaded',
      'Under review',
      'Awaiting payment',
      'Follow-up required',
      'Partially paid',
      'Paid',
      'Closed',
    ]);
  });

  it('derives 1 highest-priority pending action per case (overdue > discrepancy > missing > open), max 4', () => {
    const overdueCase = enrich({
      ...createSyntheticCaseB(),
      id: 'case-1',
      invoiceRef: 'INV-1',
      dueDate: '2026-12-01', // overdue on 2026-12-06 AND also has discrepancy + missing POD
    });
    const discCase = enrich({
      ...createSyntheticCaseB(),
      id: 'case-2',
      invoiceRef: 'INV-2',
      dueDate: '2026-12-20',
      nextFollowUpDate: '2026-12-20',
    });
    const missingCase = enrich({
      ...createSyntheticCaseC(),
      id: 'case-3',
      invoiceRef: 'INV-3',
      nextFollowUpDate: '2026-12-20',
    });
    const openCase1 = enrich({
      ...createSyntheticCaseA(),
      id: 'case-4',
      invoiceRef: 'INV-4',
      dueDate: '2026-12-25',
      nextFollowUpDate: '2026-12-25',
      status: 'Awaiting payment',
    });
    const openCase2 = enrich({
      ...createSyntheticCaseA(),
      id: 'case-5',
      invoiceRef: 'INV-5',
      dueDate: '2026-12-28',
      nextFollowUpDate: '2026-12-28',
      status: 'Awaiting payment',
    });
    const closedCase = enrich({
      ...createSyntheticCaseA(),
      id: 'case-6',
      invoiceRef: 'INV-6',
      status: 'Closed',
    });

    const actions = deriveConcisePendingActions(
      [openCase1, missingCase, discCase, overdueCase, openCase2, closedCase],
      '2026-12-06'
    );

    expect(actions).toHaveLength(4);
    expect(actions.map((a) => a.caseId)).toEqual([
      'case-1',
      'case-2',
      'case-3',
      'case-4',
    ]);
    expect(actions[0].kind).toBe('followup');
    expect(actions[1].kind).toBe('discrepancy');
    expect(actions[2].kind).toBe('evidence');
    expect(actions[3].kind).toBe('followup');
  });

  it('computes pure data-driven stage gates and sticky action labels across Upload, Extract, Reconcile & Review', () => {
    const fresh = enrich({
      id: 'c-new',
      title: 'Buyer · INV-1',
      buyerName: 'Buyer Ltd',
      supplierName: 'Supplier Ltd',
      invoiceRef: 'INV-1',
      invoiceDate: null,
      dueDate: null,
      paymentTerms: null,
      reminderIntervalDays: 7,
      nextFollowUpDate: null,
      status: 'Draft',
      activeStage: 'upload',
      poTotalPaise: null,
      invoiceTotalPaise: 10000000,
      deliveryTotalPaise: null,
      documents: [],
      extractedFields: [],
      payments: [],
      discrepancies: [],
      reminderDraft: '',
      draftApproved: false,
      timeline: [],
    });

    const freshStages = getStageProgressState(fresh);
    expect(freshStages.find((s) => s.id === 'upload').unlocked).toBe(true);
    expect(freshStages.find((s) => s.id === 'extract').unlocked).toBe(false);
    expect(freshStages.find((s) => s.id === 'reconcile').unlocked).toBe(false);

    expect(
      getStickyActionBarState(fresh, { stagedFileCount: 0, extracting: false })
    ).toMatchObject({
      primaryLabel: 'Extract documents',
      action: 'run_extraction',
      disabled: true,
    });
    expect(
      getStickyActionBarState(fresh, { stagedFileCount: 2, extracting: false })
    ).toMatchObject({
      primaryLabel: 'Extract documents',
      action: 'run_extraction',
      disabled: false,
    });

    const extracted = enrich({
      ...fresh,
      activeStage: 'extract',
      dueDate: '2026-12-20',
      documents: [
        { id: 'd1', type: 'po', extractStatus: 'extracted', verified: true },
        { id: 'd2', type: 'invoice', extractStatus: 'extracted', verified: true },
        { id: 'd3', type: 'challan', extractStatus: 'needs_review', verified: false },
      ],
      extractedFields: [
        { id: 'f1', docId: 'd1', label: 'PO Amount', value: '₹1,00,000', needsReview: false, confirmed: false, evidenceStatus: 'verified' },
        { id: 'f2', docId: 'd2', label: 'Invoice Due Date', value: '2026-12-20', needsReview: false, confirmed: false, evidenceStatus: 'verified' },
        { id: 'f3', docId: 'd2', label: 'PO Ref', value: null, status: 'not_present', evidenceStatus: 'not_present', needsReview: false, confirmed: false },
        { id: 'f4', docId: 'd3', label: 'Gate Remark', value: '90 received', status: 'needs_review', needsReview: true, confirmed: false, evidenceStatus: 'verified' },
      ],
    });

    expect(getStickyActionBarState(extracted)).toMatchObject({
      primaryLabel: 'Confirm 2 verified fields & continue',
      action: 'confirm_verified_and_continue',
      disabled: false,
    });

    // Simulate confirming ONLY verified fields (NOT f4 needsReview, NOT f3 not_present)
    const afterVerifiedOnly = enrich({
      ...extracted,
      extractedFields: extracted.extractedFields.map((f) =>
        !isNotPresentField(f) && !f.needsReview ? { ...f, confirmed: true } : f
      ),
    });
    expect(afterVerifiedOnly.extractedFields.find((f) => f.id === 'f1').confirmed).toBe(true);
    expect(afterVerifiedOnly.extractedFields.find((f) => f.id === 'f3').confirmed).toBe(false);
    expect(afterVerifiedOnly.extractedFields.find((f) => f.id === 'f4').confirmed).toBe(false);
    expect(getStickyActionBarState(afterVerifiedOnly)).toMatchObject({
      primaryLabel: 'Resolve 1 field(s) to continue',
      action: 'focus_first_needs_review',
      disabled: false,
    });

    // Reloaded half-finished Reconcile case with undecided discrepancy
    const sampleB = enrich(createSyntheticCaseB());
    const resolvedFieldsSampleB = enrich({
      ...sampleB,
      extractedFields: sampleB.extractedFields.map((f) => ({
        ...f,
        needsReview: false,
        confirmed: true,
      })),
    });
    const reconStages = getStageProgressState(resolvedFieldsSampleB);
    expect(reconStages.find((s) => s.id === 'upload').completed).toBe(true);
    expect(reconStages.find((s) => s.id === 'validate').completed).toBe(true);
    expect(reconStages.find((s) => s.id === 'reconcile').unlocked).toBe(true);
    expect(reconStages.find((s) => s.id === 'review').unlocked).toBe(false);
    expect(getStickyActionBarState(resolvedFieldsSampleB)).toMatchObject({
      primaryLabel: 'Decide on the ₹20,000 difference',
      action: 'scroll_to_decision',
    });

    const decidedSampleB = enrich({
      ...resolvedFieldsSampleB,
      discrepancies: [{ id: 'disc-delivery-shortfall', decision: 'confirm', note: 'Verified short delivery' }],
    });
    expect(getStageProgressState(decidedSampleB).find((s) => s.id === 'review').unlocked).toBe(true);
    expect(getStickyActionBarState(decidedSampleB)).toMatchObject({
      primaryLabel: 'Continue to report',
      action: 'proceed_review',
    });

    const reviewStageCase = enrich({ ...decidedSampleB, activeStage: 'review' });
    expect(getStickyActionBarState(reviewStageCase)).toMatchObject({
      primaryLabel: 'Print / Save as PDF',
      action: 'print_report',
    });
  });

  it('gates developer tools behind ?dev=1 in session storage', () => {
    const storage = makeMemorySessionStorage();
    expect(resolveDevMode('', storage)).toBe(false);
    expect(resolveDevMode('?dev=1', storage)).toBe(true);
    expect(resolveDevMode('', storage)).toBe(true);
    expect(resolveDevMode('?dev=0', storage)).toBe(false);
    expect(resolveDevMode('', storage)).toBe(false);
  });

  it('propagates dueDate and invoiceDate ONLY from Evidence-verified or Human-confirmed invoice fields, never from Needs-review or not_present', () => {
    const base = {
      id: 'c-prop',
      title: 'Buyer · INV-P',
      buyerName: 'Buyer Co',
      supplierName: 'Supplier Co',
      invoiceRef: 'INV-P',
      invoiceDate: null,
      dueDate: null,
      paymentTerms: null,
      reminderIntervalDays: 7,
      nextFollowUpDate: null,
      status: 'Under review',
      activeStage: 'extract',
      poTotalPaise: null,
      invoiceTotalPaise: 10000000,
      deliveryTotalPaise: null,
      documents: [{ id: 'inv1', type: 'invoice', extractStatus: 'extracted', issuedDate: null }],
      extractedFields: [
        {
          id: 'due-nr',
          docId: 'inv1',
          key: 'due_date',
          label: 'Invoice Due Date',
          value: '2026-12-01',
          status: 'needs_review',
          needsReview: true,
          confirmed: false,
          evidenceStatus: 'evidence_not_found',
        },
        {
          id: 'iss-np',
          docId: 'inv1',
          key: 'invoice_date',
          label: 'Invoice Date',
          value: null,
          status: 'not_present',
          needsReview: false,
          confirmed: false,
          evidenceStatus: 'not_present',
        },
      ],
      payments: [],
      discrepancies: [],
      reminderDraft: '',
      draftApproved: false,
      timeline: [],
    };

    // Needs-review and not_present values NEVER propagate
    const unverifiedResult = syncDatesFromVerifiedInvoiceFields(base);
    expect(unverifiedResult.dueDate).toBeNull();
    expect(unverifiedResult.invoiceDate).toBeNull();

    // Case C stays null ("not established") and blocks gate until edited/marked missing
    const caseC = syncDatesFromVerifiedInvoiceFields(createSyntheticCaseC());
    expect(caseC.dueDate).toBeNull();
    expect(getValidationGateState(caseC).blocked).toBe(true);

    // Extracted Case C invoice with empty not_present due_date still blocks until explicitlyMarkedMissing
    const extractedCaseC = enrich({
      ...base,
      extractedFields: [
        {
          id: 'due-empty',
          docId: 'inv1',
          key: 'due_date',
          label: 'Invoice Due Date',
          value: null,
          status: 'not_present',
          evidenceStatus: 'not_present',
          needsReview: false,
          confirmed: false,
          explicitlyMissing: false,
        },
      ],
    });
    expect(getValidationGateState(extractedCaseC).blocked).toBe(true);
    const markedMissing = enrich({
      ...extractedCaseC,
      extractedFields: extractedCaseC.extractedFields.map((f) => ({
        ...f,
        explicitlyMissing: true,
      })),
    });
    expect(markedMissing.dueDate).toBeNull();
    expect(getValidationGateState(markedMissing).blocked).toBe(false);

    // Evidence-verified invoice fields DO propagate to dueDate and invoiceDate and drive overdue pending actions
    const verifiedCase = enrich(
      syncDatesFromVerifiedInvoiceFields({
        ...base,
        extractedFields: [
          {
            id: 'due-ok',
            docId: 'inv1',
            key: 'due_date',
            label: 'Invoice Due Date',
            value: '2026-12-02',
            status: 'evidence_verified',
            needsReview: false,
            confirmed: false,
            evidenceStatus: 'verified',
          },
          {
            id: 'iss-ok',
            docId: 'inv1',
            key: 'invoice_date',
            label: 'Invoice Issue Date',
            value: '2026-11-10',
            status: 'human_confirmed',
            needsReview: false,
            confirmed: true,
            evidenceStatus: 'verified',
          },
        ],
      })
    );
    expect(verifiedCase.dueDate).toBe('2026-12-02');
    expect(verifiedCase.invoiceDate).toBe('2026-11-10');

    const overdueActions = deriveConcisePendingActions([verifiedCase], '2026-12-06');
    expect(overdueActions).toHaveLength(1);
    expect(overdueActions[0].title).toMatch(/Overdue/);
    expect(overdueActions[0].meta).toMatch(/2026-12-02/);
  });

  it('allows creating a case without buyerEmail while preserving strict positive integer-paise validation & clean report output', () => {
    const valid = CreateCaseInputSchema.safeParse({
      buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
      supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
      invoiceRef: 'INV-2026-0814',
      invoiceAmountPaise: 20000000,
    });
    expect(valid.success).toBe(true);
    expect(valid.data.reminderIntervalDays).toBe(7);

    const badAmount = CreateCaseInputSchema.safeParse({
      buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
      supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
      invoiceRef: 'INV-2026-0814',
      invoiceAmountPaise: 0,
    });
    expect(badAmount.success).toBe(false);

    const noEmailCase = enrich({
      ...createSyntheticCaseA(),
      buyerEmail: null,
    });
    const gate = getValidationGateState(noEmailCase);
    const report = buildRecoveryReportModel(noEmailCase, gate);
    const partiesSection = report.sections.find((s) => s.num === '02');
    expect(partiesSection).toBeDefined();
    expect(partiesSection.paragraphs.some((l) => /null|undefined/.test(l))).toBe(false);
    expect(partiesSection.paragraphs.some((l) => l.includes('Buyer: Sahyadri Industrial Valves Pvt. Ltd.'))).toBe(true);
  });
});
