import { formatINRFromPaise } from '../../data/evidenceCaseData.js';

export function ReconciliationPanel({
  reconciliation,
  extraSimulatedPaymentPaise,
  onToggleSimulatedPayment,
}) {
  const isSimulated = extraSimulatedPaymentPaise > 0;

  return (
    <section
      className="glass-panel"
      aria-labelledby="reconciliation-heading"
    >
      <div className="glass-panel__header">
        <div>
          <h2 className="glass-panel__title" id="reconciliation-heading">
            Deterministic Paise Ledger
          </h2>
          <p className="glass-panel__subtitle">
            Integer arithmetic · Synthetic sample values
          </p>
        </div>

        <button
          type="button"
          className={[
            'btn btn--compact',
            isSimulated ? 'btn--active' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-pressed={isSimulated}
          onClick={onToggleSimulatedPayment}
        >
          {isSimulated ? 'Reset +₹40,000' : 'Simulate +₹40,000 Payment'}
        </button>
      </div>

      <div className="ledger-table">
        <div className="ledger-row">
          <div className="ledger-row__label">
            Purchase Order &amp; Invoice
            <span className="ledger-row__sub">PO-2026-409 ↔ INV-2026-0814</span>
          </div>
          <span className="ledger-row__value">
            {formatINRFromPaise(reconciliation.invoiceTotalPaise)}
          </span>
        </div>

        <div className="ledger-row">
          <div className="ledger-row__label">
            Verified Payment Received
            <span className="ledger-row__sub">
              {isSimulated ? 'UTR-904821 + simulated tranche' : 'UTR-904821 NEFT credit'}
            </span>
          </div>
          <span className="ledger-row__value">
            − {formatINRFromPaise(reconciliation.paymentReceivedPaise)}
          </span>
        </div>

        <div className="ledger-row ledger-row--primary">
          <div className="ledger-row__label">
            Invoice Outstanding Balance
            <span className="ledger-row__sub">₹2,00,000 invoice minus verified credits</span>
          </div>
          <span className="ledger-row__value">
            {formatINRFromPaise(reconciliation.invoiceOutstandingPaise)}
          </span>
        </div>

        <div className="ledger-row ledger-row--discrepancy">
          <div className="ledger-row__label">
            Delivery Discrepancy (Review)
            <span className="ledger-row__sub">LR-8821: 10 units short of invoice qty</span>
          </div>
          <span className="ledger-row__value">
            {formatINRFromPaise(reconciliation.deliveryDiscrepancyPaise)}
          </span>
        </div>

        <div className="ledger-row">
          <div className="ledger-row__label">
            Undisputed Delivered Balance
            <span className="ledger-row__sub">₹1,80,000 delivered minus payments</span>
          </div>
          <span className="ledger-row__value">
            {formatINRFromPaise(reconciliation.undisputedDeliveredBalancePaise)}
          </span>
        </div>
      </div>

      <p className="ledger-rule-note">
        Disputed ₹20,000 variance is never auto-deducted from invoice total until a human reviewer verifies signed POD evidence.
      </p>
    </section>
  );
}
