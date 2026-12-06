import { assertIntegerPaise, roundHalfUpPaise } from '../constants/money.js';

/**
 * Computes unit * rate in exact integer paise (with half-up rounding if rate/qty yields sub-paise).
 */
export function calculateLineTotalPaise({ quantity, unitPricePaise }) {
  assertIntegerPaise(unitPricePaise, 'unitPricePaise');
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity < 0) {
    throw new RangeError(`Invalid line quantity: ${String(quantity)}`);
  }
  if (Number.isInteger(quantity)) {
    return assertIntegerPaise(quantity * unitPricePaise, 'lineTotalPaise');
  }
  return assertIntegerPaise(roundHalfUpPaise(quantity * unitPricePaise), 'lineTotalPaise');
}

/**
 * Deterministic financial calculation engine.
 *
 * Non-negotiable policy guarantees:
 * 1. All money values are integer paise; no float currency drift.
 * 2. Delivery discrepancies NEVER auto-deduct from invoice balance (claimed).
 * 3. Overpayments are explicitly flagged (overpaymentPaise > 0) rather than silently producing negative due balances.
 */
export function calculateCaseFinancials({
  poTotalPaise = null,
  invoiceTotalPaise = null,
  deliveryTotalPaise = null,
  payments = [],
  discrepancies = [],
} = {}) {
  if (poTotalPaise !== null) assertIntegerPaise(poTotalPaise, 'poTotalPaise');
  if (invoiceTotalPaise !== null) assertIntegerPaise(invoiceTotalPaise, 'invoiceTotalPaise');
  if (deliveryTotalPaise !== null) assertIntegerPaise(deliveryTotalPaise, 'deliveryTotalPaise');

  let totalPaidPaise = 0;
  for (const payment of payments) {
    const amt = assertIntegerPaise(payment.amountPaise, 'payment.amountPaise');
    if (amt < 0) {
      throw new RangeError('Payment amountPaise cannot be negative');
    }
    totalPaidPaise += amt;
  }

  const invoiceBalanceClaimedPaise =
    invoiceTotalPaise !== null ? Math.max(invoiceTotalPaise - totalPaidPaise, 0) : null;

  const overpaymentPaise =
    invoiceTotalPaise !== null ? Math.max(totalPaidPaise - invoiceTotalPaise, 0) : 0;
  const isOverpaid = overpaymentPaise > 0;

  // Delivery shortfall computed strictly without deducting from claimed balance
  const deliveryVariancePaise =
    invoiceTotalPaise !== null && deliveryTotalPaise !== null && invoiceTotalPaise > deliveryTotalPaise
      ? invoiceTotalPaise - deliveryTotalPaise
      : 0;

  let discrepancyUnderReviewPaise = 0;
  if (Array.isArray(discrepancies) && discrepancies.length > 0) {
    for (const d of discrepancies) {
      if (d.decision === 'ignore') continue;
      if (typeof d.variancePaise === 'number' && Number.isSafeInteger(d.variancePaise) && d.variancePaise > 0) {
        discrepancyUnderReviewPaise += d.variancePaise;
      }
    }
  } else {
    discrepancyUnderReviewPaise = deliveryVariancePaise;
  }

  // Informational undisputed delivered balance is strictly null if delivery record is missing
  let undisputedDeliveredBalancePaise = null;
  if (deliveryTotalPaise !== null) {
    const deliveredCap =
      invoiceTotalPaise !== null ? Math.min(deliveryTotalPaise, invoiceTotalPaise) : deliveryTotalPaise;
    undisputedDeliveredBalancePaise = Math.max(deliveredCap - totalPaidPaise, 0);
  }

  return {
    poTotalPaise,
    invoiceTotalPaise,
    deliveryTotalPaise,
    totalPaidPaise,
    invoiceBalanceClaimedPaise,
    discrepancyUnderReviewPaise,
    undisputedDeliveredBalancePaise,
    overpaymentPaise,
    isOverpaid,
    deliveryVariancePaise,
  };
}
