import { useEffect, useState } from 'react';
import { MAX_FREE_TEXT_LENGTH } from '@shared/schemas/inputValidation.js';
import { formatINR } from '@shared/constants/money.js';
import {
  getDiscrepancyDecisionMeta,
  submitDiscrepancyDecision,
} from '../../utils/discrepancyDecision.js';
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
  const [editingDecisions, setEditingDecisions] = useState({});
  const [savingDecisions, setSavingDecisions] = useState({});
  const [saveErrors, setSaveErrors] = useState({});

  const gate = getValidationGateState(caseRecord);
  const reconciliationBlocked = gate.blocked;

  useEffect(() => {
    setNotes({});
    setNoteErrors({});
    setEditingDecisions({});
    setSavingDecisions({});
    setSaveErrors({});
  }, [caseRecord.id]);

  async function handleDecision(disc, decision) {
    if (savingDecisions[disc.id]) return;
    const rawNote = notes[disc.id] !== undefined ? notes[disc.id] : disc.note || '';
    setNoteErrors((prev) => ({ ...prev, [disc.id]: undefined }));
    setSaveErrors((prev) => ({ ...prev, [disc.id]: undefined }));
    setSavingDecisions((prev) => ({ ...prev, [disc.id]: true }));
    try {
      const outcome = await submitDiscrepancyDecision({
        discrepancyId: disc.id,
        decision,
        rawNote,
        isSaving: false,
        onSaveDecision,
      });
      if (outcome.noteError) {
        setNoteErrors((prev) => ({ ...prev, [disc.id]: outcome.noteError }));
      } else if (outcome.saveError) {
        setSaveErrors((prev) => ({ ...prev, [disc.id]: outcome.saveError }));
      } else if (outcome.ok) {
        setEditingDecisions((prev) => ({ ...prev, [disc.id]: false }));
        setNotes((prev) => ({ ...prev, [disc.id]: outcome.note }));
      }
    } finally {
      setSavingDecisions((prev) => ({ ...prev, [disc.id]: false }));
    }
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
              const decisionMeta = getDiscrepancyDecisionMeta(disc.decision);
              const isEditing = Boolean(editingDecisions[disc.id]);
              const isSaving = Boolean(savingDecisions[disc.id]);
              const showDecisionActions = !decisionMeta.isSaved || isEditing;

              return (
                <div
                  key={disc.id}
                  className="panel panel--amber"
                  data-reconcile-disc={disc.id}
                  data-disc-decision={disc.decision}
                  style={{ padding: 14 }}
                >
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
                      data-disc-status-badge={disc.id}
                      className={`status-chip ${decisionMeta.chipClass}`}
                    >
                      {decisionMeta.isSaved ? decisionMeta.badgeLabel : `Decision: ${disc.decision}`}
                    </span>
                  </div>

                  <p className="field-hint">{disc.detail}</p>

                  {showDecisionActions ? (
                    <>
                      <div className="field-group">
                        <label htmlFor={`note-${disc.id}`} className="field-label">
                          Human Reviewer Note
                        </label>
                        <input
                          id={`note-${disc.id}`}
                          type="text"
                          maxLength={MAX_FREE_TEXT_LENGTH}
                          className="field-input"
                          disabled={isSaving}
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

                      {saveErrors[disc.id] && (
                        <div className="field-error" role="alert" data-disc-save-error={disc.id}>
                          {saveErrors[disc.id]}
                        </div>
                      )}

                      <div className="btn-group" data-disc-action-buttons={disc.id}>
                        <button
                          type="button"
                          disabled={reconciliationBlocked || isSaving}
                          className={`btn btn--compact${disc.decision === 'confirm' ? ' btn--primary' : ''}`}
                          onClick={() => handleDecision(disc, 'confirm')}
                        >
                          {isSaving ? 'Saving…' : 'Confirm Discrepancy'}
                        </button>
                        <button
                          type="button"
                          disabled={reconciliationBlocked || isSaving}
                          className={`btn btn--compact${disc.decision === 'dispute' ? ' btn--amber' : ''}`}
                          onClick={() => handleDecision(disc, 'dispute')}
                        >
                          {isSaving ? 'Saving…' : 'Dispute Buyer Claim'}
                        </button>
                        <button
                          type="button"
                          disabled={reconciliationBlocked || isSaving}
                          className={`btn btn--compact${disc.decision === 'ignore' ? ' btn--danger' : ''}`}
                          onClick={() => handleDecision(disc, 'ignore')}
                        >
                          {isSaving ? 'Saving…' : 'Ignore with Note'}
                        </button>
                        {isEditing && (
                          <button
                            type="button"
                            disabled={isSaving}
                            className="btn btn--compact"
                            onClick={() => {
                              setEditingDecisions((prev) => ({ ...prev, [disc.id]: false }));
                              setNoteErrors((prev) => ({ ...prev, [disc.id]: undefined }));
                              setSaveErrors((prev) => ({ ...prev, [disc.id]: undefined }));
                              setNotes((prev) => ({ ...prev, [disc.id]: disc.note || '' }));
                            }}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div
                      className="recon-check-card"
                      data-disc-saved-summary={disc.id}
                      style={{ padding: '10px 12px', gap: 6 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ fontSize: 13 }}>
                          <strong>Review decision: {decisionMeta.displayLabel}</strong>
                          <div className="field-hint">
                            {disc.note ? (
                              <>
                                Reviewer note: <span>{disc.note}</span>
                              </>
                            ) : (
                              'No reviewer note added.'
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn--compact"
                          data-change-decision={disc.id}
                          onClick={() => {
                            setNotes((prev) => ({ ...prev, [disc.id]: disc.note || '' }));
                            setEditingDecisions((prev) => ({ ...prev, [disc.id]: true }));
                          }}
                        >
                          Change Decision
                        </button>
                      </div>
                    </div>
                  )}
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
