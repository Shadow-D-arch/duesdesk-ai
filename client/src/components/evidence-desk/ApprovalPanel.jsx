import { SYNTHETIC_CASE_META, formatINRFromPaise } from '../../data/evidenceCaseData.js';

export function ApprovalPanel({
  reconciliation,
  resolutionStrategy,
  humanApproved,
  reminderOpen,
  onChangeStrategy,
  onToggleApproved,
  onToggleReminder,
  onInspectDiscrepancy,
}) {
  const claimAmount =
    resolutionStrategy === 'undisputed'
      ? reconciliation.undisputedDeliveredBalancePaise
      : reconciliation.invoiceOutstandingPaise;

  return (
    <section
      className="glass-panel glass-panel--amber"
      aria-labelledby="approval-heading"
    >
      <div className="glass-panel__header">
        <div>
          <h2 className="glass-panel__title" id="approval-heading">
            Human Review &amp; Recovery Gate
          </h2>
          <p className="glass-panel__subtitle">
            Manual approval required before issuing buyer notices
          </p>
        </div>

        <button
          type="button"
          className="btn btn--amber btn--compact"
          onClick={onInspectDiscrepancy}
        >
          Inspect LR-8821
        </button>
      </div>

      <div className="approval-gate">
        <div className="approval-options" role="radiogroup" aria-label="Discrepancy handling choice">
          <label className="approval-toggle">
            <input
              type="radio"
              name="discrepancy-strategy"
              value="undisputed"
              checked={resolutionStrategy === 'undisputed'}
              onChange={() => onChangeStrategy('undisputed')}
            />
            <span>
              Request undisputed {formatINRFromPaise(reconciliation.undisputedDeliveredBalancePaise)}
            </span>
          </label>

          <label className="approval-toggle">
            <input
              type="radio"
              name="discrepancy-strategy"
              value="full-invoice"
              checked={resolutionStrategy === 'full-invoice'}
              onChange={() => onChangeStrategy('full-invoice')}
            />
            <span>
              Claim full {formatINRFromPaise(reconciliation.invoiceOutstandingPaise)} w/ POD check
            </span>
          </label>
        </div>

        <label className="approval-toggle">
          <input
            type="checkbox"
            checked={humanApproved}
            onChange={(e) => onToggleApproved(e.target.checked)}
          />
          <span>
            Supplier reviewer verified quantities &amp; cleared draft preview
          </span>
        </label>

        <div className="btn-group">
          <button
            type="button"
            className="btn btn--amber"
            disabled={!humanApproved}
            aria-expanded={reminderOpen}
            onClick={onToggleReminder}
          >
            {reminderOpen ? 'Hide Reminder Draft' : 'Preview Payment Reminder Draft'}
          </button>
        </div>

        {reminderOpen && humanApproved && (
          <div className="reminder-preview" aria-live="polite">
            <div className="reminder-preview__subject">
              Draft Subject: Payment Follow-up · {SYNTHETIC_CASE_META.caseId} (INV-2026-0814)
            </div>
            <div>
              Dear Accounts Payable Team at {SYNTHETIC_CASE_META.buyerName},
            </div>
            <div>
              Thank you for partial NEFT credit ({formatINRFromPaise(reconciliation.paymentReceivedPaise)}, UTR-904821) against Invoice INV-2026-0814. Our dispatch review notes your gate log of 90/100 units on Challan LR-8821.
            </div>
            <div>
              {resolutionStrategy === 'undisputed'
                ? `Please process the undisputed delivered balance of ${formatINRFromPaise(claimAmount)} while we share signed POD reconciliation for the remaining 10-unit variance (${formatINRFromPaise(reconciliation.deliveryDiscrepancyPaise)}).`
                : `Total invoice outstanding stands at ${formatINRFromPaise(claimAmount)}. Attached is PO-2026-409 and Challan LR-8821 for joint verification of the 10-unit dispatch record.`}
            </div>
            <div className="glass-panel__subtitle">
              Demo preview only — no external message is sent by DuesDesk AI without your separate dispatch action.
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
