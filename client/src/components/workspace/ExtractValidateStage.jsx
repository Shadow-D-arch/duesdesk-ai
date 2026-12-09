import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileWarning,
  Pencil,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { DOCUMENT_TYPES } from '@shared/constants/caseStatuses.js';
import {
  isIrrelevantDocumentRecord,
  isUncertainDocumentRecord,
} from '@shared/constants/documentRelevance.js';
import { MAX_FREE_TEXT_LENGTH, validateFreeText } from '@shared/schemas/inputValidation.js';
import {
  canMarkFieldNotInDocument,
  doesEditedValueMatchQuote,
  NOT_IN_DOCUMENT_TOOLTIP,
} from '../../utils/extractedFieldEdit.js';
import {
  getDocumentRelevanceMeta,
  getFieldStatusMeta,
  getValidationGateState,
  isFieldNeedingReview,
  isNotPresentField,
} from '../../utils/extractionStatus.js';
import {
  checkCaseDetailsAgainstInvoice,
  findCaseFormatWarnings,
} from '../../utils/workspaceActions.js';
import { HelpTooltip } from '../common/HelpTooltip.jsx';
import { FieldEditDialog } from './FieldEditDialog.jsx';

export function ExtractValidateStage({
  stageMode,
  caseRecord,
  selectedDocId,
  stageHeadingRef = null,
  firstNeedsReviewRef = null,
  caseDetailsCheckRef = null,
  undoMissingState = null,
  onUpdateField,
  onRevertFieldToAi,
  onToggleConfirmField,
  onMarkFieldMissing,
  onUndoMarkMissing,
  onResolveCaseDetails,
  onChangeDocType,
  onRemoveDoc,
  onGoToUpload,
}) {
  const [editingId, setEditingId] = useState(null);
  const [gateWarning, setGateWarning] = useState('');
  const [keepEntryKey, setKeepEntryKey] = useState(null);
  const [keepEntryNote, setKeepEntryNote] = useState('');
  const [keepEntryError, setKeepEntryError] = useState('');

  const docs = caseRecord.documents || [];
  const fields = caseRecord.extractedFields || [];
  const gate = getValidationGateState(caseRecord);
  const caseCheck = checkCaseDetailsAgainstInvoice(caseRecord);
  const formatWarnings = findCaseFormatWarnings(caseRecord);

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

  const firstNeedsReviewId = gate.needsReviewFields[0]?.id || null;
  const editingField = editingId ? fields.find((f) => f.id === editingId) || null : null;
  const editingDoc = editingField ? docById.get(editingField.docId) : null;
  const editingDocLabel =
    editingDoc?.code || editingDoc?.fileName || editingDoc?.title || 'Document';

  function handleSaveEdit(fieldId, validatedValue, reason) {
    onUpdateField(fieldId, validatedValue, reason);
    setEditingId(null);
    setGateWarning('');
  }

  function handleConfirmKeepEntry(row) {
    const noteCheck = validateFreeText(keepEntryNote, {
      required: true,
      maxLength: MAX_FREE_TEXT_LENGTH,
      label: 'Reason note',
    });
    if (!noteCheck.valid) {
      setKeepEntryError(noteCheck.error);
      return;
    }
    setKeepEntryError('');
    setKeepEntryKey(null);
    setKeepEntryNote('');
    onResolveCaseDetails?.(row.key, 'keep_entry', row.rawDocValue, noteCheck.value);
  }

  return (
    <section className="panel stage-reveal" aria-labelledby="extract-stage-heading">
      <div className="panel__head">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2
              className="panel__title"
              id="extract-stage-heading"
              ref={stageHeadingRef}
              tabIndex={-1}
            >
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
            Verbatim evidence citations show the document page (or &quot;page unknown&quot;). Use the action bar below to confirm evidence-verified fields and resolve any Needs-review items.
          </p>
        </div>
      </div>

      {formatWarnings.length > 0 && (
        <div
          className="panel panel--amber"
          role="status"
          data-legacy-format-notice
          style={{ padding: 11, gap: 4 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={15} color="#FFB020" aria-hidden="true" />
            <strong style={{ fontSize: 13 }}>Some details do not meet current format rules</strong>
          </div>
          <span className="field-hint">
            This case remains accessible cleanly. You can review or edit flagged fields below: {formatWarnings.join(' · ')}
          </span>
        </div>
      )}

      {caseCheck.applicable && (
        <div
          ref={caseDetailsCheckRef}
          tabIndex={-1}
          className={`panel ${caseCheck.hasBlockingMismatch ? 'panel--amber' : ''}`}
          data-case-details-check
          aria-label="Case details check"
          style={{ padding: 13, gap: 10 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: 13.5 }}>Case details check</strong>
              <div className="field-hint">
                Compares your entered Buyer, Supplier, Invoice Ref, Claimed Amount
                {caseCheck.rows.some((r) => r.key === 'buyerGstin' || r.key === 'supplierGstin')
                  ? ', and entered GSTIN(s)'
                  : ''}{' '}
                against <strong>{caseCheck.comparedAmountLabel}</strong>.
              </div>
            </div>
            <span
              data-case-check-badge
              className={`status-chip ${
                caseCheck.hasBlockingMismatch
                  ? 'status-chip--review'
                  : caseCheck.hasSimilarNotice
                    ? 'status-chip--awaiting'
                    : 'status-chip--paid'
              }`}
            >
              {caseCheck.hasBlockingMismatch
                ? 'Mismatch blocks confirm'
                : caseCheck.hasSimilarNotice
                  ? 'Review similarity note'
                  : 'Matches invoice'}
            </span>
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            {caseCheck.rows.map((row) => (
              <div
                key={row.key}
                data-case-check-row={row.key}
                data-case-check-status={row.status}
                className={`recon-check-card${row.status === 'mismatch' || row.status === 'probably_same' ? ' recon-check-card--warn' : ''}`}
                style={{ padding: '9px 11px', gap: 6 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 12.5 }}>{row.label}</strong>
                  {row.status === 'match' && (
                    <span className="status-chip status-chip--paid">
                      <CheckCircle2 size={12} aria-hidden="true" />
                      <span>Match: {row.userDisplay}</span>
                    </span>
                  )}
                  {row.status === 'probably_same' && (
                    <div className="btn-group">
                      <span className="status-chip status-chip--awaiting">
                        Probably the same
                      </span>
                      <button
                        type="button"
                        className="btn btn--compact"
                        data-case-check-looks-right={row.key}
                        onClick={() =>
                          onResolveCaseDetails?.(row.key, 'confirmed_similar', row.rawDocValue)
                        }
                      >
                        Looks right
                      </button>
                    </div>
                  )}
                  {row.status === 'kept_entry' && (
                    <span className="status-chip status-chip--uploaded">
                      Kept your entry ({row.note})
                    </span>
                  )}
                  {row.status === 'not_extracted' && (
                    <span className="status-chip status-chip--draft">
                      Not extracted on invoice
                    </span>
                  )}
                  {row.status === 'mismatch' && (
                    <span className="status-chip status-chip--review">Mismatch</span>
                  )}
                </div>

                {(row.status === 'mismatch' || row.status === 'probably_same') && (
                  <div className="field-hint" style={{ color: 'var(--dd-ink-secondary)' }}>
                    You entered <strong>{row.userDisplay}</strong>, the invoice says{' '}
                    <strong>{row.docDisplay}</strong>.
                  </div>
                )}

                {row.status === 'mismatch' && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn--primary btn--compact"
                        data-case-check-use-doc={row.key}
                        onClick={() => {
                          setKeepEntryKey(null);
                          setKeepEntryError('');
                          onResolveCaseDetails?.(row.key, 'use_doc', row.rawDocValue);
                        }}
                      >
                        Use the document value
                      </button>
                      <button
                        type="button"
                        className="btn btn--compact"
                        data-case-check-keep-entry={row.key}
                        onClick={() => {
                          setKeepEntryKey(row.key);
                          setKeepEntryNote('');
                          setKeepEntryError('');
                        }}
                      >
                        Keep my entry
                      </button>
                    </div>

                    {keepEntryKey === row.key && (
                      <div style={{ display: 'grid', gap: 6 }}>
                        <input
                          type="text"
                          maxLength={MAX_FREE_TEXT_LENGTH}
                          className="field-input"
                          data-case-check-keep-note={row.key}
                          placeholder="Short reason for keeping your entry (required, max 500 chars)..."
                          aria-label={`Reason for keeping your entry for ${row.label}`}
                          value={keepEntryNote}
                          onChange={(e) => {
                            setKeepEntryNote(e.target.value);
                            setKeepEntryError('');
                          }}
                        />
                        {keepEntryError && (
                          <span className="field-error" role="alert">
                            {keepEntryError}
                          </span>
                        )}
                        <div className="btn-group">
                          <button
                            type="button"
                            className="btn btn--amber btn--compact"
                            data-case-check-confirm-keep={row.key}
                            onClick={() => handleConfirmKeepEntry(row)}
                          >
                            Save note &amp; keep my entry
                          </button>
                          <button
                            type="button"
                            className="btn btn--compact"
                            onClick={() => {
                              setKeepEntryKey(null);
                              setKeepEntryError('');
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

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
                }}
              >
                <Plus size={12} aria-hidden="true" />
                <span>Add manually</span>
              </button>
            )}
          </div>
        </div>
      )}

      {undoMissingState && (
        <div
          className="panel panel--amber"
          role="status"
          data-undo-not-in-doc-banner
          style={{ padding: 11 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13 }}>
              Marked <strong>{undoMissingState.fieldLabel}</strong> as Not in document.
            </span>
            <button
              type="button"
              className="btn btn--compact btn--primary"
              data-undo-not-in-doc-btn
              onClick={() => onUndoMarkMissing?.()}
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>Undo</span>
            </button>
          </div>
        </div>
      )}

      {(gate.irrelevantCount > 0 || gate.uncertainCount > 0) && (
        <div style={{ display: 'grid', gap: 10 }} data-extract-relevance-alerts>
          {gate.irrelevantDocs.map((doc) => {
            const rel = getDocumentRelevanceMeta(doc);
            return (
              <div
                key={`rel-alert-${doc.id}`}
                className="panel panel--danger"
                role="alert"
                data-doc-relevance="irrelevant"
                style={{ padding: 13, gap: 8 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <FileWarning size={16} color="var(--dd-danger-soft)" aria-hidden="true" />
                    <strong style={{ color: 'var(--dd-danger-soft)' }}>{rel.heading}</strong>
                    <span className="field-hint mono">({doc.fileName})</span>
                  </div>
                  <span className="status-chip status-chip--followup">Excluded from verification</span>
                </div>
                <p style={{ margin: 0, fontSize: 13 }}>{rel.message}</p>
                {rel.reason && <div className="field-hint">{rel.reason}</div>}
                <div className="field-hint">
                  <strong>Please upload one of the following:</strong>{' '}
                  {rel.supportedCategories.join(' · ')}
                </div>
                <div className="btn-group">
                  {onGoToUpload && (
                    <button
                      type="button"
                      className="btn btn--compact"
                      onClick={onGoToUpload}
                    >
                      Upload another document
                    </button>
                  )}
                  {onRemoveDoc && (
                    <button
                      type="button"
                      className="btn btn--danger btn--compact"
                      onClick={() => onRemoveDoc(doc.id)}
                    >
                      Remove rejected file
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {gate.uncertainDocs.map((doc) => {
            const rel = getDocumentRelevanceMeta(doc);
            return (
              <div
                key={`rel-uncertain-${doc.id}`}
                className="panel panel--amber"
                role="status"
                data-doc-relevance="uncertain"
                style={{ padding: 13, gap: 8 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AlertTriangle size={16} color="#FFB020" aria-hidden="true" />
                    <strong style={{ color: 'var(--dd-amber-soft)' }}>{rel.heading}</strong>
                    <span className="field-hint mono">({doc.fileName})</span>
                  </div>
                  <span className="status-chip status-chip--review">Review required</span>
                </div>
                <p style={{ margin: 0, fontSize: 13 }}>{rel.message}</p>
                {rel.reason && <div className="field-hint">{rel.reason}</div>}
                <div className="btn-group">
                  {onChangeDocType && (
                    <select
                      aria-label={`Assign payment category for ${doc.fileName}`}
                      className="field-select"
                      style={{ width: 'auto', minHeight: 30, padding: '2px 8px', fontSize: 12 }}
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) onChangeDocType(doc.id, e.target.value);
                      }}
                    >
                      <option value="" disabled>
                        Confirm payment-related category...
                      </option>
                      {DOCUMENT_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {onGoToUpload && (
                    <button
                      type="button"
                      className="btn btn--compact"
                      onClick={onGoToUpload}
                    >
                      Replace document
                    </button>
                  )}
                  {onRemoveDoc && (
                    <button
                      type="button"
                      className="btn btn--danger btn--compact"
                      onClick={() => onRemoveDoc(doc.id)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {fields.length === 0 ? (
        <p className="field-hint">
          {gate.noRelevantDocsExtracted
            ? 'No relevant payment recovery fields extracted. Remove rejected documents and upload an Invoice, Purchase Order, Delivery Challan, Payment Proof, or Buyer Correspondence PDF.'
            : 'No extracted fields yet. Go to UPLOAD stage to upload PDFs or load demo documents and run extraction.'}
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
                  firstNeedsReviewId={firstNeedsReviewId}
                  firstNeedsReviewRef={firstNeedsReviewRef}
                  onSetEditing={(id) => setEditingId(id)}
                  onRevertFieldToAi={(id) => {
                    onRevertFieldToAi?.(id);
                    setGateWarning('');
                  }}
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

      {editingField && (
        <FieldEditDialog
          key={editingField.id}
          field={editingField}
          docLabel={editingDocLabel}
          onSave={handleSaveEdit}
          onRevertToAi={(id) => {
            onRevertFieldToAi?.(id);
            setEditingId(null);
            setGateWarning('');
          }}
          onClose={() => setEditingId(null)}
        />
      )}
    </section>
  );
}

function FragmentGroup({
  group,
  selectedDocId,
  firstNeedsReviewId,
  firstNeedsReviewRef,
  onSetEditing,
  onRevertFieldToAi,
  onToggleConfirmField,
  onMarkFieldMissing,
}) {
  const { doc, presentFields, notPresentFields } = group;
  const docLabel = doc.code || doc.fileName || doc.title || 'Document';
  const relMeta =
    doc && !isIrrelevantDocumentRecord(doc) && !isUncertainDocumentRecord(doc)
      ? getDocumentRelevanceMeta(doc)
      : null;

  return (
    <>
      {presentFields.map((field) => {
        const isSelectedDoc = selectedDocId && field.docId === selectedDocId;
        const isMarkedMissing = Boolean(field.explicitlyMissing);
        const isFirstNeedsReview = Boolean(
          firstNeedsReviewId && field.id === firstNeedsReviewId
        );
        const needsFlag = isFieldNeedingReview(field) || isFirstNeedsReview;
        const statusMeta = getFieldStatusMeta(field);
        const showNotInDocBtn =
          Boolean(onMarkFieldMissing) && canMarkFieldNotInDocument(field, doc.type);
        const differsFromQuote =
          Boolean(field.editedByYou) &&
          !doesEditedValueMatchQuote(field.value, field.evidenceRef?.sourceText);

        return (
          <tr
            key={field.id}
            ref={isFirstNeedsReview ? firstNeedsReviewRef : undefined}
            tabIndex={isFirstNeedsReview ? -1 : undefined}
            data-extract-field={field.id}
            data-first-needs-review={isFirstNeedsReview ? 'true' : undefined}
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
              <div className="field-hint">
                {docLabel}
                {relMeta ? ` · ${relMeta.categoryLabel}` : ' · UNCERTAIN'}
              </div>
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
              {field.value ? (
                <span>{field.value}</span>
              ) : isMarkedMissing ? (
                <span className="status-chip status-chip--uploaded">
                  Not in document
                </span>
              ) : (
                <span className="status-chip status-chip--review">
                  Needs review (missing)
                </span>
              )}
              {field.editedByYou && (
                <div className="field-hint mono" data-ai-read-note={field.id}>
                  AI read: {field.aiOriginalValue || 'Empty'}
                </div>
              )}
              {differsFromQuote && (
                <div
                  className="field-hint"
                  style={{ color: 'var(--dd-amber-soft)' }}
                  data-quote-differs-note={field.id}
                >
                  Your value differs from the quoted text
                </div>
              )}
            </td>

            <td data-label="Verification / Status">
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                <span className={`status-chip ${statusMeta.chipClass}`}>
                  {statusMeta.label}
                </span>
                <HelpTooltip
                  entryId={statusMeta.key === 'marked_missing' ? 'not-in-document' : 'badges'}
                  label={statusMeta.label}
                />
                {field.editedByYou && (
                  <>
                    <span className="status-chip status-chip--uploaded" data-edited-by-you={field.id}>
                      Edited by you
                    </span>
                    <HelpTooltip entryId="badges" label="Edited by you" />
                  </>
                )}
              </div>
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
                  data-edit-field-btn={field.id}
                  onClick={() => onSetEditing(field.id)}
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
                {showNotInDocBtn && (
                  <button
                    type="button"
                    className={`btn btn--compact ${isMarkedMissing ? 'btn--primary' : ''}`}
                    aria-pressed={isMarkedMissing}
                    title={NOT_IN_DOCUMENT_TOOLTIP}
                    data-not-in-doc-btn={field.id}
                    onClick={() => onMarkFieldMissing(field.id)}
                  >
                    <FileWarning size={12} aria-hidden="true" />
                    <span>{isMarkedMissing ? 'Not in document (set)' : 'Not in document'}</span>
                  </button>
                )}
                {field.editedByYou && onRevertFieldToAi && (
                  <button
                    type="button"
                    className="btn btn--compact"
                    data-revert-ai-row-btn={field.id}
                    onClick={() => onRevertFieldToAi(field.id)}
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    <span>Revert to AI value</span>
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
                {notPresentFields.map((f) => (
                  <span key={f.id} className="not-present-chip">
                    <span>{f.label}</span>
                    <button
                      type="button"
                      className="btn btn--compact"
                      aria-label={`Add ${f.label} manually for ${docLabel}`}
                      onClick={() => onSetEditing(f.id)}
                    >
                      <Plus size={12} aria-hidden="true" />
                      <span>Add manually</span>
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
