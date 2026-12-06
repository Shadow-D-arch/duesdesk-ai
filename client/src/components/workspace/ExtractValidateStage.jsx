import { useState } from 'react';
import { AlertTriangle, Check, CheckCheck, FileWarning, Pencil, Plus } from 'lucide-react';
import {
  getFieldStatusMeta,
  getValidationGateState,
  isFieldNeedingReview,
  isNotPresentField,
} from '../../utils/extractionStatus.js';

export function ExtractValidateStage({
  stageMode,
  caseRecord,
  selectedDocId,
  onUpdateField,
  onToggleConfirmField,
  onBulkConfirmVerified,
  onMarkFieldMissing,
  onProceedReconcile,
}) {
  const [editingId, setEditingId] = useState(null);
  const [draftVal, setDraftVal] = useState('');
  const [gateWarning, setGateWarning] = useState('');

  const docs = caseRecord.documents || [];
  const fields = caseRecord.extractedFields || [];
  const gate = getValidationGateState(caseRecord);

  const docById = new Map(docs.map((d) => [d.id, d]));
  const docGroups = docs
    .map((doc) => {
      const docFields = fields.filter((f) => f.docId === doc.id);
      return {
        docId: doc.id,
        doc,
        presentFields: docFields.filter((f) => !isNotPresentField(f)),
        notPresentFields: docFields.filter((f) => isNotPresentField(f)),
      };
    })
    .filter((g) => g.presentFields.length > 0 || g.notPresentFields.length > 0);

  const orphanFields = fields.filter((f) => !docById.has(f.docId));
  if (orphanFields.length > 0) {
    docGroups.push({
      docId: 'unassigned',
      doc: { id: 'unassigned', code: 'DOC', fileName: 'Document' },
      presentFields: orphanFields.filter((f) => !isNotPresentField(f)),
      notPresentFields: orphanFields.filter((f) => isNotPresentField(f)),
    });
  }

  const invoiceDueDateField = fields.find(
    (f) =>
      docById.get(f.docId)?.type === 'invoice' &&
      (f.key === 'due_date' || f.label?.toLowerCase().includes('due date'))
  );

  const heading =
    stageMode === 'extract'
      ? '2. Structured Field Extraction & Evidence Citations'
      : '3. Field Validation & Confirmation Gate';

  function handleProceed() {
    if (gate.blocked) {
      setGateWarning(gate.gateMessage);
      return;
    }
    setGateWarning('');
    onProceedReconcile();
  }

  function handleSaveEdit(fieldId, requireNonEmpty = false) {
    const trimmed = draftVal.trim();
    if (requireNonEmpty && !trimmed) {
      return;
    }
    onUpdateField(fieldId, trimmed || null);
    setEditingId(null);
    setDraftVal('');
    setGateWarning('');
  }

  return (
    <section className="panel stage-reveal" aria-labelledby="extract-stage-heading">
      <div className="panel__head">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 className="panel__title" id="extract-stage-heading">
              {heading}
            </h2>
            {fields.length > 0 && (
              <span
                data-review-header-status
                className={`status-chip ${
                  gate.needsReviewCount > 0
                    ? 'status-chip--review'
                    : gate.awaitingConfirmCount > 0
                      ? 'status-chip--awaiting'
                      : 'status-chip--paid'
                }`}
              >
                {gate.reviewHeaderText}
              </span>
            )}
          </div>
          <p className="panel__sub">
            Verbatim evidence citations show the document page (or &quot;page unknown&quot;). Confirm evidence-verified fields and resolve any Needs-review items before reconciliation.
          </p>
        </div>

        <div className="btn-group">
          {onBulkConfirmVerified && (
            <button
              type="button"
              className="btn btn--compact"
              data-bulk-confirm-verified
              disabled={gate.awaitingConfirmCount === 0}
              onClick={() => {
                onBulkConfirmVerified();
                setGateWarning('');
              }}
            >
              <CheckCheck size={14} aria-hidden="true" />
              <span>Confirm all evidence-verified fields</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn--primary btn--compact"
            data-proceed-reconcile
            onClick={handleProceed}
          >
            Proceed to Reconcile
          </button>
        </div>
      </div>

      {gateWarning && (
        <div className="panel panel--amber" role="alert" data-gate-warning style={{ padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={15} color="#FFB020" aria-hidden="true" />
            <span>{gateWarning}</span>
          </div>
        </div>
      )}

      {gate.missingInvoiceDueDate && (
        <div
          className="panel panel--amber"
          role="status"
          data-missing-due-date-banner
          style={{ padding: 12 }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={15} color="#FFB020" aria-hidden="true" />
              <span>
                <strong>Due date missing: needs review, never guessed.</strong>{' '}
                The invoice does not specify a due date; add it manually if supplied separately, or keep it blank for reconciliation review.
              </span>
            </div>
            {invoiceDueDateField && (
              <button
                type="button"
                className="btn btn--compact"
                onClick={() => {
                  setEditingId(invoiceDueDateField.id);
                  setDraftVal(invoiceDueDateField.value || '');
                }}
              >
                <Plus size={12} aria-hidden="true" />
                <span>Add manually</span>
              </button>
            )}
          </div>
        </div>
      )}

      {fields.length === 0 ? (
        <p className="field-hint">
          No extracted fields yet. Go to UPLOAD stage to upload PDFs or load demo documents and run extraction.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Extracted Value</th>
                <th scope="col">Verification / Status</th>
                <th scope="col">Evidence Reference</th>
                <th scope="col">Human Action</th>
              </tr>
            </thead>
            <tbody>
              {docGroups.map((group) => (
                <FragmentGroup
                  key={group.docId}
                  group={group}
                  selectedDocId={selectedDocId}
                  editingId={editingId}
                  draftVal={draftVal}
                  onSetEditing={(id, initialVal) => {
                    setEditingId(id);
                    setDraftVal(initialVal);
                  }}
                  onDraftChange={setDraftVal}
                  onCancelEdit={() => setEditingId(null)}
                  onSaveEdit={handleSaveEdit}
                  onToggleConfirmField={(id) => {
                    onToggleConfirmField(id);
                    setGateWarning('');
                  }}
                  onMarkFieldMissing={
                    onMarkFieldMissing
                      ? (id) => {
                          onMarkFieldMissing(id);
                          setGateWarning('');
                        }
                      : null
                  }
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function FragmentGroup({
  group,
  selectedDocId,
  editingId,
  draftVal,
  onSetEditing,
  onDraftChange,
  onCancelEdit,
  onSaveEdit,
  onToggleConfirmField,
  onMarkFieldMissing,
}) {
  const { doc, presentFields, notPresentFields } = group;
  const docLabel = doc.code || doc.fileName || doc.title || 'Document';

  return (
    <>
      {presentFields.map((field) => {
        const isSelectedDoc = selectedDocId && field.docId === selectedDocId;
        const isEditing = editingId === field.id;
        const isMarkedMissing = Boolean(field.explicitlyMissing);
        const needsFlag = isFieldNeedingReview(field);
        const statusMeta = getFieldStatusMeta(field);

        return (
          <tr
            key={field.id}
            data-extract-field={field.id}
            data-field-status={statusMeta.key}
            style={{
              background: isSelectedDoc
                ? 'rgba(56, 189, 248, 0.08)'
                : needsFlag
                  ? 'rgba(255, 176, 32, 0.05)'
                  : undefined,
            }}
          >
            <td data-label="Field">
              <strong>{field.label}</strong>
              <div className="field-hint">{docLabel}</div>
              {field.evidenceStatus === 'evidence_not_found' && (
                <div className="field-hint" style={{ color: 'var(--dd-amber-soft)' }}>
                  evidence_not_found (needs review)
                </div>
              )}
              {field.reviewReason && field.evidenceStatus !== 'evidence_not_found' && (
                <div className="field-hint" style={{ color: 'var(--dd-amber-soft)' }}>
                  {field.reviewReason}
                </div>
              )}
            </td>

            <td data-label="Extracted Value" className="mono">
              {isEditing ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="field-input"
                    style={{ minHeight: 30, width: 170 }}
                    aria-label={`Edit ${field.label}`}
                    value={draftVal}
                    onChange={(e) => onDraftChange(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn--primary btn--compact"
                    onClick={() => onSaveEdit(field.id, false)}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn btn--compact"
                    onClick={onCancelEdit}
                  >
                    Cancel
                  </button>
                </div>
              ) : field.value ? (
                field.value
              ) : isMarkedMissing ? (
                <span className="status-chip status-chip--uploaded">
                  Explicitly marked missing
                </span>
              ) : (
                <span className="status-chip status-chip--review">
                  Needs review (missing)
                </span>
              )}
            </td>

            <td data-label="Verification / Status">
              <span className={`status-chip ${statusMeta.chipClass}`}>
                {statusMeta.label}
              </span>
            </td>

            <td data-label="Evidence Reference">
              <div>
                <strong>{field.evidenceRef?.document || 'Document'}</strong> ·{' '}
                {field.evidenceRef?.page
                  ? `Page ${field.evidenceRef.page}`
                  : 'page unknown'}
              </div>
              <code className="evidence-quote">
                {field.evidenceRef?.sourceText || 'No verbatim quote'}
              </code>
            </td>

            <td data-label="Human Action">
              <div className="btn-group">
                <button
                  type="button"
                  className="btn btn--compact"
                  onClick={() => onSetEditing(field.id, field.value || '')}
                >
                  <Pencil size={12} aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  className={`btn btn--compact ${
                    field.confirmed
                      ? ''
                      : needsFlag
                        ? 'btn--amber'
                        : ''
                  }`}
                  aria-pressed={Boolean(field.confirmed)}
                  onClick={() => onToggleConfirmField(field.id)}
                >
                  <Check size={12} aria-hidden="true" />
                  <span>{field.confirmed ? 'Confirmed' : 'Confirm'}</span>
                </button>
                {onMarkFieldMissing && (
                  <button
                    type="button"
                    className={`btn btn--compact ${isMarkedMissing ? 'btn--primary' : ''}`}
                    aria-pressed={isMarkedMissing}
                    onClick={() => onMarkFieldMissing(field.id)}
                  >
                    <FileWarning size={12} aria-hidden="true" />
                    <span>{isMarkedMissing ? 'Missing marked' : 'Mark Missing'}</span>
                  </button>
                )}
              </div>
            </td>
          </tr>
        );
      })}

      {notPresentFields.length > 0 && (
        <tr
          key={`not-present-${group.docId}`}
          data-not-present-doc={group.docId}
          className="extract-not-present-row"
        >
          <td colSpan={5}>
            <div className="extract-not-present-wrap">
              <span className="field-hint">
                <strong style={{ color: 'var(--dd-ink-secondary)' }}>{docLabel}:</strong>{' '}
                Not in this document ({notPresentFields.length}):{' '}
                {notPresentFields.map((f) => f.label).join(', ')}
              </span>

              <div className="btn-group">
                {notPresentFields.map((f) =>
                  editingId === f.id ? (
                    <div
                      key={f.id}
                      style={{
                        display: 'inline-flex',
                        gap: 6,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <input
                        type="text"
                        className="field-input"
                        style={{ minHeight: 30, width: 170 }}
                        placeholder={`Enter ${f.label}...`}
                        aria-label={`Add ${f.label} manually for ${docLabel}`}
                        value={draftVal}
                        onChange={(e) => onDraftChange(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn--primary btn--compact"
                        disabled={!draftVal.trim()}
                        onClick={() => onSaveEdit(f.id, true)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn--compact"
                        onClick={onCancelEdit}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <span key={f.id} className="not-present-chip">
                      <span>{f.label}</span>
                      <button
                        type="button"
                        className="btn btn--compact"
                        aria-label={`Add ${f.label} manually for ${docLabel}`}
                        onClick={() => onSetEditing(f.id, '')}
                      >
                        <Plus size={12} aria-hidden="true" />
                        <span>Add manually</span>
                      </button>
                    </span>
                  )
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
