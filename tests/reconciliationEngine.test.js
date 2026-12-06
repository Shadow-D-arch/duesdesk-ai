import { describe, expect, it } from 'vitest';
import { reconcileCaseDocuments } from '../shared/engines/reconciliationEngine.js';
import {
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../client/src/data/syntheticCases.js';

describe('reconciliationEngine — cross-document verification & discrepancy flagging', () => {
  it('reconciles Case A cleanly without discrepancies', () => {
    const res = reconcileCaseDocuments(createSyntheticCaseA());
    expect(res.discrepancies).toHaveLength(0);
    expect(res.financials.invoiceBalanceClaimedPaise).toBe(10000000);
    expect(res.recommendedStatus).toBe('Awaiting payment');
  });

  it('reconciles Case B with ₹1,50,000 claimed, ₹20,000 discrepancy, ₹1,30,000 undisputed, Under review', () => {
    const res = reconcileCaseDocuments(createSyntheticCaseB());
    expect(res.financials.invoiceBalanceClaimedPaise).toBe(15000000);
    expect(res.financials.discrepancyUnderReviewPaise).toBe(2000000);
    expect(res.financials.undisputedDeliveredBalancePaise).toBe(13000000);
    expect(res.recommendedStatus).toBe('Under review');
    expect(res.discrepancies.some((d) => d.id === 'disc-delivery-shortfall' && d.variancePaise === 2000000)).toBe(true);
  });

  it('flags missing due date and missing delivery record on Case C without guessing dates', () => {
    const caseC = createSyntheticCaseC();
    const res = reconcileCaseDocuments(caseC);
    expect(caseC.dueDate).toBeNull();
    expect(res.financials.undisputedDeliveredBalancePaise).toBeNull();
    expect(res.discrepancies.map((d) => d.id)).toContain('disc-missing-delivery');
    expect(res.discrepancies.map((d) => d.id)).toContain('disc-missing-due-date');
    expect(res.recommendedStatus).toBe('Under review');
  });

  it('preserves human ignore decision without changing invoice claimed balance', () => {
    const caseB = createSyntheticCaseB();
    caseB.discrepancies = [{ id: 'disc-delivery-shortfall', decision: 'ignore', note: 'Minor transit allowance' }];
    const res = reconcileCaseDocuments(caseB);
    expect(res.financials.invoiceBalanceClaimedPaise).toBe(15000000);
    expect(res.financials.discrepancyUnderReviewPaise).toBe(0);
    expect(res.discrepancies[0].decision).toBe('ignore');
    expect(res.discrepancies[0].note).toBe('Minor transit allowance');
  });
});
