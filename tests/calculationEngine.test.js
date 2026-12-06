import { describe, expect, it } from 'vitest';
import {
  formatINR,
  parseRupeesToPaise,
  roundHalfUpPaise,
} from '../shared/constants/money.js';
import {
  calculateCaseFinancials,
  calculateLineTotalPaise,
} from '../shared/engines/calculationEngine.js';
import {
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../client/src/data/syntheticCases.js';

describe('calculationEngine — integer paise determinism', () => {
  it('calculates Case A cleanly (₹1,00,000, zero payment)', () => {
    const caseA = createSyntheticCaseA();
    const res = calculateCaseFinancials({
      poTotalPaise: caseA.poTotalPaise,
      invoiceTotalPaise: caseA.invoiceTotalPaise,
      deliveryTotalPaise: caseA.deliveryTotalPaise,
      payments: caseA.payments,
      discrepancies: caseA.discrepancies,
    });

    expect(res.invoiceBalanceClaimedPaise).toBe(10000000);
    expect(res.discrepancyUnderReviewPaise).toBe(0);
    expect(res.undisputedDeliveredBalancePaise).toBe(10000000);
    expect(res.isOverpaid).toBe(false);
    expect(formatINR(res.invoiceBalanceClaimedPaise)).toBe('₹1,00,000');
  });

  it('calculates Case B strictly without auto-deducting ₹20,000 discrepancy', () => {
    const caseB = createSyntheticCaseB();
    const res = calculateCaseFinancials({
      poTotalPaise: caseB.poTotalPaise,
      invoiceTotalPaise: caseB.invoiceTotalPaise,
      deliveryTotalPaise: caseB.deliveryTotalPaise,
      payments: caseB.payments,
    });

    expect(res.totalPaidPaise).toBe(5000000);
    expect(res.invoiceBalanceClaimedPaise).toBe(15000000);
    expect(res.discrepancyUnderReviewPaise).toBe(2000000);
    expect(res.undisputedDeliveredBalancePaise).toBe(13000000);
    expect(formatINR(res.invoiceBalanceClaimedPaise)).toBe('₹1,50,000');
    expect(formatINR(res.discrepancyUnderReviewPaise)).toBe('₹20,000');
    expect(formatINR(res.undisputedDeliveredBalancePaise)).toBe('₹1,30,000');
  });

  it('withholds undisputed delivered balance when Case C delivery record is missing', () => {
    const caseC = createSyntheticCaseC();
    const res = calculateCaseFinancials({
      poTotalPaise: caseC.poTotalPaise,
      invoiceTotalPaise: caseC.invoiceTotalPaise,
      deliveryTotalPaise: caseC.deliveryTotalPaise,
      payments: caseC.payments,
    });

    expect(res.invoiceBalanceClaimedPaise).toBe(14500000);
    expect(res.undisputedDeliveredBalancePaise).toBeNull();
    expect(formatINR(res.undisputedDeliveredBalancePaise)).toBe('Not established');
  });

  it('handles partial payments cumulatively without float error', () => {
    const res = calculateCaseFinancials({
      poTotalPaise: 20000000,
      invoiceTotalPaise: 20000000,
      deliveryTotalPaise: 18000000,
      payments: [
        { amountPaise: 3000050 }, // ₹30,000.50
        { amountPaise: 1999950 }, // ₹19,999.50
      ],
    });

    expect(res.totalPaidPaise).toBe(5000000);
    expect(res.invoiceBalanceClaimedPaise).toBe(15000000);
    expect(res.undisputedDeliveredBalancePaise).toBe(13000000);
  });

  it('flags overpayment explicitly and never drops claimed balance negative', () => {
    const res = calculateCaseFinancials({
      poTotalPaise: 10000000,
      invoiceTotalPaise: 10000000,
      deliveryTotalPaise: 10000000,
      payments: [{ amountPaise: 11500000 }], // ₹1,15,000 paid against ₹1,00,000
    });

    expect(res.invoiceBalanceClaimedPaise).toBe(0);
    expect(res.undisputedDeliveredBalancePaise).toBe(0);
    expect(res.isOverpaid).toBe(true);
    expect(res.overpaymentPaise).toBe(1500000);
    expect(formatINR(res.overpaymentPaise)).toBe('₹15,000');
  });

  it('handles zero payment cleanly', () => {
    const res = calculateCaseFinancials({
      invoiceTotalPaise: 7500000,
      deliveryTotalPaise: 7500000,
      payments: [],
    });

    expect(res.totalPaidPaise).toBe(0);
    expect(res.invoiceBalanceClaimedPaise).toBe(7500000);
  });

  it('rounds sub-paise accurately and parses INR strings safely', () => {
    expect(parseRupeesToPaise('19.99')).toBe(1999);
    expect(parseRupeesToPaise('19.995')).toBe(2000);
    expect(parseRupeesToPaise('₹2,00,000.50')).toBe(20000050);
    expect(formatINR(20000050)).toBe('₹2,00,000.50');
    expect(roundHalfUpPaise(100.5)).toBe(101);
    expect(roundHalfUpPaise(100.49)).toBe(100);
    expect(calculateLineTotalPaise({ quantity: 2.5, unitPricePaise: 1005 })).toBe(2513);
    expect(() => calculateCaseFinancials({ invoiceTotalPaise: 123.45 })).toThrow(RangeError);
  });
});
