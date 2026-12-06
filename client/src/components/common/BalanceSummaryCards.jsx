import { useEffect, useRef } from 'react';
import { formatINR } from '@shared/constants/money.js';
import { HelpTooltip } from './HelpTooltip.jsx';

export function BalanceSummaryCards({
  financials,
  animateNonce = 0,
  prefersReduced = false,
}) {
  const claimedRef = useRef(null);
  const discRef = useRef(null);
  const undisputedRef = useRef(null);
  const prevValuesRef = useRef(null);

  useEffect(() => {
    if (!financials) return undefined;

    const claimedTarget = financials.invoiceBalanceClaimedPaise ?? 0;
    const discTarget = financials.discrepancyUnderReviewPaise ?? 0;
    const undisputedTarget = financials.undisputedDeliveredBalancePaise;

    function writeExact() {
      if (claimedRef.current) {
        claimedRef.current.textContent = formatINR(financials.invoiceBalanceClaimedPaise);
      }
      if (discRef.current) {
        discRef.current.textContent = formatINR(financials.discrepancyUnderReviewPaise);
      }
      if (undisputedRef.current) {
        undisputedRef.current.textContent =
          undisputedTarget !== null
            ? formatINR(undisputedTarget)
            : 'Delivery proof missing';
      }
      prevValuesRef.current = {
        claimed: claimedTarget,
        disc: discTarget,
        undisputed: undisputedTarget,
      };
    }

    if (animateNonce === 0 || prefersReduced || !prevValuesRef.current) {
      writeExact();
      return undefined;
    }

    const from = prevValuesRef.current;
    let startTs = null;
    let rafId = 0;
    const durationMs = 460;

    function tick(now) {
      if (startTs === null) startTs = now;
      const t = Math.min((now - startTs) / durationMs, 1);
      const eased = 1 - Math.pow(1 - t, 3);

      if (claimedRef.current && financials.invoiceBalanceClaimedPaise !== null) {
        const val = Math.round(from.claimed + (claimedTarget - from.claimed) * eased);
        claimedRef.current.textContent = formatINR(val);
      }
      if (discRef.current && financials.discrepancyUnderReviewPaise !== null) {
        const val = Math.round(from.disc + (discTarget - from.disc) * eased);
        discRef.current.textContent = formatINR(val);
      }
      if (undisputedRef.current && undisputedTarget !== null && from.undisputed !== null) {
        const val = Math.round(from.undisputed + (undisputedTarget - from.undisputed) * eased);
        undisputedRef.current.textContent = formatINR(val);
      }

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        writeExact();
      }
    }

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      writeExact();
    };
  }, [
    animateNonce,
    prefersReduced,
    financials?.invoiceBalanceClaimedPaise,
    financials?.discrepancyUnderReviewPaise,
    financials?.undisputedDeliveredBalancePaise,
  ]);

  if (!financials) return null;

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="balance-trio" aria-label="Deterministic case balance breakdown">
        <div className="balance-card balance-card--claimed">
          <span className="balance-card__label">Invoice balance (claimed)</span>
          <span
            ref={claimedRef}
            className="balance-card__value mono"
            data-summary-claimed-balance
          >
            {formatINR(financials.invoiceBalanceClaimedPaise)}
          </span>
          <span className="balance-card__hint">
            Invoice {formatINR(financials.invoiceTotalPaise)} minus verified credits{' '}
            {formatINR(financials.totalPaidPaise)}
          </span>
        </div>

        <div className="balance-card balance-card--discrepancy">
          <span className="balance-card__label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            <span>Under review (discrepancy)</span>
            <HelpTooltip entryId="difference-not-deducted" label="Under review" />
          </span>
          <span
            ref={discRef}
            className="balance-card__value mono"
            data-summary-discrepancy-balance
          >
            {formatINR(financials.discrepancyUnderReviewPaise)}
          </span>
          <span className="balance-card__hint">
            Isolated for human decision — never auto-deducted from invoice balance
          </span>
        </div>

        <div className="balance-card balance-card--undisputed">
          <span className="balance-card__label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            <span>Undisputed delivered balance (informational)</span>
            <HelpTooltip entryId="claimed-vs-undisputed" label="Undisputed delivered balance" />
          </span>
          <span
            ref={undisputedRef}
            className="balance-card__value mono"
            data-summary-undisputed-balance
          >
            {financials.undisputedDeliveredBalancePaise !== null
              ? formatINR(financials.undisputedDeliveredBalancePaise)
              : 'Delivery proof missing'}
          </span>
          <span className="balance-card__hint">
            {financials.deliveryTotalPaise !== null
              ? `Delivered ${formatINR(financials.deliveryTotalPaise)} minus payments ${formatINR(financials.totalPaidPaise)}`
              : 'Cannot establish delivered balance without delivery challan / POD'}
          </span>
        </div>
      </div>

      {financials.isOverpaid && (
        <div className="overpayment-banner" role="alert" data-overpayment-banner>
          Overpayment Flagged: Verified receipts exceed invoice total by{' '}
          <span className="mono">{formatINR(financials.overpaymentPaise)}</span>. Invoice claimed balance stays clamped at ₹0.
        </div>
      )}
    </div>
  );
}
