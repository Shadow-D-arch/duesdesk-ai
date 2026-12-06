import { AlertTriangle, FileCheck2, FileWarning, Quote, X } from 'lucide-react';
import { formatINR } from '@shared/constants/money.js';
import { HelpTooltip } from '../common/HelpTooltip.jsx';
import {
  getFieldStatusMeta,
  isFieldNeedingReview,
  isNotPresentField,
} from '../../utils/extractionStatus.js';
import {
  getDiscrepancyEvidenceLines,
  getRelevantDocumentCitation,
} from '../../utils/recoveryReport.js';

const HEADER_RANK_RE =
  /^(?:document[_\s]?(?:type|code)|title|issuer|supplier|buyer|carrier|po[_\s]?number|invoice[_\s]?number|challan[_\s]?number|doc[_\s]?type|doc[_\s]?code)$/i;

function fieldInspectorPriority(field) {
  if (isFieldNeedingReview(field)) return 0;
  if (/short|diff|variance|remark|amount|total|value|paid|credit/i.test(`${field.key || ''} ${field.label || ''}`)) {
    return 1;
  }
  if (!HEADER_RANK_RE.test(field.key || '') && !HEADER_RANK_RE.test(field.label || '')) {
    return 2;
  }
  return 3;
}

export function DeskInspectorPanel({ caseRecord, selectedNode, onClose }) {
  if (!selectedNode) {
    return null;
  }

  const { doc, docType, isMissing, title, missingReason, status } = selectedNode;
  const docFields = doc
    ? (caseRecord.extractedFields || []).filter((f) => f.docId === doc.id)
    : [];
  const presentDocFields = [...docFields.filter((f) => !isNotPresentField(f))].sort(
    (a, b) => fieldInspectorPriority(a) - fieldInspectorPriority(b)
  );
  const notPresentDocFields = docFields.filter((f) => isNotPresentField(f));
  const primaryCitation = doc
    ? getRelevantDocumentCitation(doc, presentDocFields)
    : null;

  const discTypeMap = {
    po: ['disc-po-invoice-mismatch'],
    invoice: [
      'disc-delivery-shortfall',
      'disc-delivery-excess',
      'disc-po-invoice-mismatch',
      'disc-overpayment',
    ],
    challan: ['disc-delivery-shortfall', 'disc-delivery-excess', 'disc-missing-delivery'],
    payment_proof: ['disc-overpayment'],
  };
  const relevantDiscIds = discTypeMap[docType] || [];
  const activeDiscrepancy = (caseRecord.reconciliation?.discrepancies || []).find((d) =>
    relevantDiscIds.includes(d.id)
  );
  const discrepancyEvidence = activeDiscrepancy
    ? getDiscrepancyEvidenceLines(activeDiscrepancy, caseRecord)
    : null;

  const missingDueDateNotice =
    docType === 'invoice' && !caseRecord.dueDate
      ? 'Invoice due date is blank / absent — never guessed.'
      : null;

  return (
    <aside
      className="desk-glass-card desk-glass-panel--blur desk-inspector-inline"
      aria-label="Selected document inspector"
      data-desk-inspector={selectedNode.id}
    >
      <div className="desk-inspector-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="desk-glass-card__title">Selected document</span>
          <span
            className={`status-chip ${
              isMissing
                ? missingReason
                  ? 'status-chip--review'
                  : 'status-chip--awaiting'
                : status === 'exception'
                  ? 'status-chip--review'
                  : 'status-chip--paid'
            }`}
          >
            {isMissing ? 'Missing' : status === 'exception' ? 'Needs review' : 'Verified'}
          </span>
        </div>

        {onClose && (
          <button
            type="button"
            className="btn btn--compact"
            data-inspector-close
            onClick={onClose}
            aria-label="Close document inspector"
          >
            <X size={13} aria-hidden="true" />
            <span>Close</span>
          </button>
        )}
      </div>

      {isMissing ? (
        <div className="desk-inspector-missing">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileWarning size={16} color="#FFB020" aria-hidden="true" />
            <strong>{title}</strong>
          </div>
          <p className="field-hint" style={{ margin: 0 }}>
            {missingReason || 'Document has not been uploaded or extracted yet.'}
          </p>
          {docType === 'challan' && (
            <div className="desk-inspector-flag">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>Undisputed delivered balance withheld (not fabricated).</span>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="desk-inspector-doc-meta">
            <div>
              <strong style={{ fontSize: 13.5 }}>{doc.title}</strong>
              <div className="field-hint mono">
                {doc.code} · {doc.issuedDate || 'Date missing'}
              </div>
              {doc.extractionLabel && (
                <span
                  className={`status-chip ${
                    doc.extractionMode === 'ai_extraction'
                      ? 'status-chip--paid'
                      : 'status-chip--review'
                  }`}
                  style={{ marginTop: 4 }}
                >
                  {doc.extractionLabel}
                </span>
              )}
            </div>
            <div className="mono" style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
              {doc.extractedAmountPaise !== null ? formatINR(doc.extractedAmountPaise) : 'Note'}
            </div>
          </div>

          <p className="desk-inspector-summary">{doc.summary}</p>

          {primaryCitation && (
            <div className="desk-inspector-citation" data-inspector-primary-citation>
              <div className="desk-inspector-citation__ref">
                <FileCheck2 size={12} aria-hidden="true" />
                <span className="mono">
                  {primaryCitation.docName} · {primaryCitation.pageText} ·{' '}
                  {primaryCitation.fieldName}
                </span>
              </div>
              <div className="desk-inspector-citation__quote">
                <Quote size={11} aria-hidden="true" />
                <span>{primaryCitation.sourceText}</span>
              </div>
            </div>
          )}

          {discrepancyEvidence && discrepancyEvidence.items.length > 0 && (
            <div
              className="desk-inspector-fields"
              data-inspector-discrepancy-quotes
              style={{ gap: 6 }}
            >
              <div className="desk-inspector-fields__heading">
                Discrepancy Evidence Quotes
              </div>
              {discrepancyEvidence.items.map((item, idx) => (
                <div key={idx} className="desk-inspector-citation">
                  <div className="desk-inspector-citation__ref">
                    <Quote size={11} aria-hidden="true" />
                    <span className="mono">
                      {item.docName} ({item.pageText}) · {item.fieldName}
                    </span>
                  </div>
                  <div className="desk-inspector-citation__quote">
                    <span>{item.sourceText}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {missingDueDateNotice && (
            <div className="desk-inspector-flag" role="status">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>
                <strong>Needs review:</strong> {missingDueDateNotice}
              </span>
            </div>
          )}

          <div className="desk-inspector-fields">
            <div className="desk-inspector-fields__heading">
              Extracted Fields ({presentDocFields.length})
            </div>

            {presentDocFields.length === 0 ? (
              <span className="field-hint">
                No present extracted field records tied to this artifact yet.
              </span>
            ) : (
              presentDocFields.map((field) => {
                const isFlagged = isFieldNeedingReview(field);
                const statusMeta = getFieldStatusMeta(field);
                return (
                  <div
                    key={field.id}
                    className={`desk-field-row${isFlagged ? ' desk-field-row--review' : ''}`}
                  >
                    <div className="desk-field-row__top">
                      <span className="desk-field-row__label">{field.label}</span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                        <span
                          className={`desk-field-badge ${
                            isFlagged
                              ? 'desk-field-badge--review'
                              : 'desk-field-badge--ok'
                          }`}
                        >
                          {statusMeta.label}
                        </span>
                        <HelpTooltip
                          entryId={
                            statusMeta.key === 'marked_missing' ? 'not-in-document' : 'badges'
                          }
                          label={statusMeta.label}
                        />
                        {field.editedByYou && (
                          <>
                            <span className="desk-field-badge desk-field-badge--ok">
                              Edited by you
                            </span>
                            <HelpTooltip entryId="badges" label="Edited by you" />
                          </>
                        )}
                      </div>
                    </div>

                    <div className="desk-field-row__val mono">
                      {field.explicitlyMissing
                        ? 'Not in document'
                        : field.value || 'Missing (never guessed)'}
                    </div>

                    {field.editedByYou && (
                      <div className="field-hint mono" style={{ fontSize: 11 }}>
                        AI read: {field.aiOriginalValue || 'Empty'}
                      </div>
                    )}

                    {field.reviewReason && isFlagged && (
                      <div className="desk-field-row__reason">{field.reviewReason}</div>
                    )}

                    {field.evidenceRef && (
                      <div className="desk-field-row__ref mono">
                        Ref: {field.evidenceRef.document} ·{' '}
                        {field.evidenceRef.page ? `p.${field.evidenceRef.page}` : 'page unknown'} — “
                        {field.evidenceRef.sourceText}”
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {notPresentDocFields.length > 0 && (
              <div className="field-hint">
                Not in this document ({notPresentDocFields.length}):{' '}
                {notPresentDocFields.map((f) => f.label).join(', ')}
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
