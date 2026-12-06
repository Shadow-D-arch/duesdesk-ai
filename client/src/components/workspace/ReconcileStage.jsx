import { useState } from 'react';
import { MAX_FREE_TEXT_LENGTH, validateFreeText } from '@shared/schemas/inputValidation.js';
import { formatINR } from '@shared/constants/money.js';
import { getValidationGateState } from '../../utils/extractionStatus.js';
import { BalanceSummaryCards } from '../common/BalanceSummaryCards.jsx';
import { EvidenceChecklistPanel } from './EvidenceChecklistPanel.jsx';

export function ReconcileStage({
  caseRecord,
  stageHeadingRef = null,
  decisionSectionRef = null,
  onSaveDecision,
  onGoToValidate,
}) {
  const { reconciliation, evidence } = caseRecord;
  const [notes, setNotes] = useState({});
  const [noteErrors, setNoteErrors] = useState({});

  const gate = getValidationGateState(caseRecord);
  const reconciliationBlocked = gate.blocked;

  function handleDecision(disc, decision) {
    const rawNote = notes[disc.id] !== undefined ? notes[disc.id] : disc.note || '';
    const check = validateFreeText(rawNote, {
      required: decision === 'ignore',
      maxLength: MAX_FREE_TEXT_LENGTH,
      label: 'Reviewer note',
    });
    if (!check.valid) {
      setNoteErrors((prev) => ({ ...prev, [disc.id]: check.error }));
      return;
    }
    setNoteErrors((prev) => ({ ...prev, [disc.id]: undefined }));
    onSaveDecision(disc.id, decision, check.value);
  }

  return (
    <div style={{ display: 'grid', gap: 16 }} className="stage-reveal">
      <section className="panel" aria-labelledby="reconcile-stage-heading">
        <div className="panel__head">
          <div>
            <h2
              className="panel__title"
              id="reconcile-stage-heading"
              ref={stageHeadingRef}
              tabIndex={-1}
            >
              4. Deterministic Reconciliation &amp; Human Review Decisions
            </h2>
            <p className="panel__sub">
              Cross-checks PO vs Invoice, Invoice vs Challan, and Invoice vs Payments using pure integer-paise arithmetic.
            </p>
          </div>
        </div>

        <BalanceSummaryCards financials={reconciliation.financials} />

        {reconciliationBlocked && (
          <div className="panel panel--amber" role="alert" style={{ padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <strong>Reconciliation Gate Active</strong>
                <div className="field-hint">
                  {gate.gateMessage}
                </div>
              </div>
              {onGoToValidate && (
                <button
                  type="button"
                  className="btn btn--amber btn--compact"
                  onClick={onGoToValidate}
                >
                  Review Pending Fields
                </button>
              )}
            </div>
          </div>
        )}

        <div className="recon-checks">
          <h3 className="field-label">Automated Cross-Document Checks</h3>
          {reconciliation.checks.map((chk) => {
            const isWarn = chk.status === 'discrepancy' || chk.status === 'mismatch' || chk.status === 'missing' || chk.status === 'overpaid';
            return (
              <div
                key={chk.id}
                className={`recon-check-card${isWarn ? ' recon-check-card--warn' : ''}`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{chk.pair}</strong>
                  <span
                    className={`status-chip ${
                      isWarn ? 'status-chip--review' : 'status-chip--paid'
                    }`}
                  >
                    {chk.status}
                  </span>
                </div>
                <span className="field-hint">{chk.summary}</span>
              </div>
            );
          })}
        </div>

        <div
          style={{ display: 'grid', gap: 10 }}
          ref={decisionSectionRef}
          tabIndex={-1}
          data-reconcile-decisions
        >
          <h3 className="field-label">
            Flagged Discrepancies ({reconciliation.discrepancies.length})
          </h3>

          {reconciliation.discrepancies.length === 0 ? (
            <p className="field-hint">
              No discrepancies or missing evidence flags detected across this case.
            </p>
          ) : (
            reconciliation.discrepancies.map((disc) => {
              const currentNote =
                notes[disc.id] !== undefined ? notes[disc.id] : disc.note || '';

              return (
                <div key={disc.id} className="panel panel--amber" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                      <strong>{disc.title}</strong>
                      <div className="field-hint">
                        {disc.pair} · Severity:{' '}
                        <span className="mono" style={{ textTransform: 'uppercase' }}>
                          {disc.severity}
                        </span>
                        {disc.variancePaise > 0 && (
                          <>
                            {' '}
                            · Variance:{' '}
                            <strong className="mono">{formatINR(disc.variancePaise)}</strong>
                          </>
                        )}
                      </div>
                    </div>

                    <span
                      className={`status-chip ${
                        disc.decision === 'pending'
                          ? 'status-chip--review'
                          : 'status-chip--uploaded'
                      }`}
                    >
                      Decision: {disc.decision}
                    </span>
                  </div>

                  <p className="field-hint">{disc.detail}</p>

                  <div className="field-group">
                    <label htmlFor={`note-${disc.id}`} className="field-label">
                      Human Reviewer Note
                    </label>
                    <input
                      id={`note-${disc.id}`}
                      type="text"
                      maxLength={MAX_FREE_TEXT_LENGTH}
                      className="field-input"
                      placeholder="Add explanation for Confirm / Dispute / Ignore (max 500 chars)..."
                      value={currentNote}
                      onChange={(e) => {
                        setNotes((prev) => ({ ...prev, [disc.id]: e.target.value }));
                        setNoteErrors((prev) => ({ ...prev, [disc.id]: undefined }));
                      }}
                    />
                    {noteErrors[disc.id] && (
                      <span className="field-error" role="alert">
                        {noteErrors[disc.id]}
                      </span>
                    )}
                  </div>

                  <div className="btn-group">
                    <button
                      type="button"
                      disabled={reconciliationBlocked}
                      className={`btn btn--compact${disc.decision === 'confirm' ? ' btn--primary' : ''}`}
                      onClick={() => handleDecision(disc, 'confirm')}
                    >
                      Confirm Discrepancy
                    </button>
                    <button
                      type="button"
                      disabled={reconciliationBlocked}
                      className={`btn btn--compact${disc.decision === 'dispute' ? ' btn--amber' : ''}`}
                      onClick={() => handleDecision(disc, 'dispute')}
                    >
                      Dispute Buyer Claim
                    </button>
                    <button
                      type="button"
                      disabled={reconciliationBlocked}
                      className={`btn btn--compact${disc.decision === 'ignore' ? ' btn--danger' : ''}`}
                      onClick={() => handleDecision(disc, 'ignore')}
                    >
                      Ignore with Note
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <EvidenceChecklistPanel evidence={evidence} caseRecord={caseRecord} />
    </div>
  );
}
