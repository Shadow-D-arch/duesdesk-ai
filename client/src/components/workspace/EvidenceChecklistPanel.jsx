import {
  getDocumentVerificationSummary,
  getValidationGateState,
} from '../../utils/extractionStatus.js';

export function EvidenceChecklistPanel({ evidence, caseRecord }) {
  if (!evidence) return null;

  const needsConfirmItems = caseRecord
    ? getValidationGateState(caseRecord).needsReviewFields.map((f) => ({
        id: `confirm-field-${f.id}`,
        label: `${f.label} (${f.value ?? 'Empty'})`,
        reason: f.reviewReason || 'Requires human confirmation.',
      }))
    : evidence.needsConfirmation;

  const docSummary = caseRecord
    ? getDocumentVerificationSummary(caseRecord)
    : {
        verifiedDocs: evidence.counts.verifiedDocs,
        totalDocs: evidence.counts.totalDocs,
        verifiedPct:
          evidence.counts.totalDocs > 0
            ? Math.round((evidence.counts.verifiedDocs / evidence.counts.totalDocs) * 100)
            : 0,
      };

  return (
    <section className="panel" aria-labelledby="checklist-heading">
      <div className="panel__head">
        <div>
          <h3 className="panel__title" id="checklist-heading">
            Evidence Completeness Checklist
          </h3>
          <p className="panel__sub">
            {docSummary.verifiedDocs} verified of {docSummary.totalDocs} relevant attached ·{' '}
            <span className="mono">{docSummary.verifiedPct}% verified</span>
            {(evidence.rejected?.length || 0) > 0 && (
              <>
                {' · '}
                <span style={{ color: 'var(--dd-danger-soft)' }}>
                  {evidence.rejected.length} irrelevant excluded
                </span>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="checklist-grid">
        <div className="checklist-bucket">
          <div className="checklist-bucket__title">
            <span>Received</span>
            <span className="status-chip status-chip--paid">{evidence.received.length}</span>
          </div>
          {evidence.received.length === 0 ? (
            <span className="field-hint">No core documents staged</span>
          ) : (
            evidence.received.map((item) => (
              <div key={item.id} className="checklist-item">
                {item.label}
              </div>
            ))
          )}
        </div>

        <div className="checklist-bucket">
          <div className="checklist-bucket__title">
            <span>Missing</span>
            <span className="status-chip status-chip--followup">{evidence.missing.length}</span>
          </div>
          {evidence.missing.length === 0 ? (
            <span className="field-hint">No missing required items</span>
          ) : (
            evidence.missing.map((item) => (
              <div key={item.id} className="checklist-item">
                <strong>{item.label}</strong>
                <div className="field-hint">{item.reason}</div>
              </div>
            ))
          )}
        </div>

        <div className="checklist-bucket">
          <div className="checklist-bucket__title">
            <span>Conflicting</span>
            <span className="status-chip status-chip--review">{evidence.conflicting.length}</span>
          </div>
          {evidence.conflicting.length === 0 ? (
            <span className="field-hint">No value conflicts detected</span>
          ) : (
            evidence.conflicting.map((item) => (
              <div key={item.id} className="checklist-item">
                <strong>{item.label}</strong>
                <div className="field-hint">{item.reason}</div>
              </div>
            ))
          )}
        </div>

        <div className="checklist-bucket">
          <div className="checklist-bucket__title">
            <span>Needs Confirmation</span>
            <span className="status-chip status-chip--review">
              {needsConfirmItems.length}
            </span>
          </div>
          {needsConfirmItems.length === 0 ? (
            <span className="field-hint">All items confirmed</span>
          ) : (
            needsConfirmItems.map((item) => (
              <div key={item.id} className="checklist-item">
                <strong>{item.label}</strong>
                <div className="field-hint">{item.reason}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
