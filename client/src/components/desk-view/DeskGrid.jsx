import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { formatINR } from '@shared/constants/money.js';
import { MAX_FREE_TEXT_LENGTH } from '@shared/schemas/inputValidation.js';
import { isDocumentVerified } from '../../utils/extractionStatus.js';
import {
  getDiscrepancyDecisionMeta,
  submitDiscrepancyDecision,
} from '../../utils/discrepancyDecision.js';
import { GlassDocCard } from '../glass/GlassDocCard.jsx';
import { DeskPathwaysSvg } from './DeskPathwaysSvg.jsx';

const NODE_SPECS = [
  {
    type: 'po',
    slotClass: 'desk-node--po',
    label: 'Purchase Order',
    missingBody: 'No Purchase Order uploaded or verified for this case yet.',
    missingRequired: true,
  },
  {
    type: 'invoice',
    slotClass: 'desk-node--invoice',
    label: 'GST Tax Invoice',
    missingBody: 'No Invoice staged for calculation or due-date extraction.',
    missingRequired: true,
  },
  {
    type: 'challan',
    slotClass: 'desk-node--challan',
    label: 'Delivery Challan',
    missingBody: 'No signed delivery proof present; delivered balance withheld cleanly.',
    missingRequired: true,
  },
  {
    type: 'payment_proof',
    slotClass: 'desk-node--payment',
    label: 'Payment Proof',
    missingBody: 'No remittance credit document matched against this invoice yet.',
    missingRequired: false,
  },
];

export function buildDeskNodes(caseRecord) {
  const docs = caseRecord.documents || [];
  const checks = caseRecord.reconciliation?.checks || [];
  const discrepancies = caseRecord.reconciliation?.discrepancies || [];
  const payments = caseRecord.payments || [];

  return NODE_SPECS.map((spec) => {
    const doc = docs.find((d) => d.type === spec.type) || null;
    if (!doc) {
      const missingFlagged =
        spec.type === 'challan' ||
        spec.type === 'po' ||
        spec.type === 'invoice' ||
        payments.length > 0;
      const missingAmount =
        spec.type === 'payment_proof' && payments.length === 0
          ? '₹0 paid'
          : spec.type === 'challan'
            ? 'Balance withheld'
            : 'Not uploaded';

      return {
        id: `missing-${spec.type}`,
        docType: spec.type,
        slotClass: spec.slotClass,
        doc: null,
        isMissing: true,
        missingFlagged,
        missingReason: spec.missingBody,
        title: `Missing: ${spec.label}`,
        status: 'missing',
        values: {
          kicker: spec.type === 'payment_proof' && payments.length === 0 ? 'UNPAID' : 'MISSING',
          statusLabel: spec.type === 'challan' ? 'Needs review' : spec.type === 'payment_proof' ? 'Unpaid' : 'Missing',
          amount: missingAmount,
          body: spec.missingBody,
          footerLeft: spec.type === 'challan' ? 'POD absent' : 'Ghost node',
          footerRight: spec.type === 'challan' ? 'Never guessed' : 'Awaiting doc',
        },
      };
    }

    const docVerified = isDocumentVerified(
      doc,
      caseRecord.extractedFields,
      caseRecord
    );
    let status = 'ok';
    let statusLabel = docVerified ? 'Verified' : 'Needs review';
    let footerLeft = docVerified ? 'Verified artifact' : 'Needs review';

    if (!docVerified) {
      status = 'exception';
    }

    if (spec.type === 'po') {
      const poChk = checks.find((c) => c.id === 'po-vs-invoice');
      if (poChk?.status === 'mismatch') {
        status = 'exception';
        statusLabel = 'Mismatch';
      }
    }

    if (spec.type === 'invoice') {
      const invTermMissing = !caseRecord.dueDate;
      const poChk = checks.find((c) => c.id === 'po-vs-invoice');
      if (invTermMissing || poChk?.status === 'mismatch' || !docVerified) {
        status = 'exception';
        statusLabel = invTermMissing ? 'Due missing' : 'Needs review';
        footerLeft = invTermMissing ? 'Due: not guessed' : footerLeft;
      } else {
        footerLeft = `Claimed ${formatINR(caseRecord.financials?.invoiceBalanceClaimedPaise ?? 0)}`;
      }
    }

    if (spec.type === 'challan') {
      const chDisc = discrepancies.find(
        (d) => d.id === 'disc-delivery-shortfall' || d.id === 'disc-delivery-excess'
      );
      if (chDisc) {
        if (chDisc.decision === 'ignore') {
          status = 'ok';
          statusLabel = 'Ignored (note)';
          footerLeft = 'Reviewer ignored';
        } else if (chDisc.decision === 'confirm') {
          status = 'exception';
          statusLabel = 'Confirmed';
          footerLeft = `${formatINR(chDisc.variancePaise)} diff`;
        } else if (chDisc.decision === 'dispute') {
          status = 'exception';
          statusLabel = 'Disputed';
          footerLeft = `${formatINR(chDisc.variancePaise)} diff`;
        } else {
          status = 'exception';
          statusLabel = 'Needs review';
          footerLeft = `${formatINR(chDisc.variancePaise)} diff`;
        }
      }
    }

    if (spec.type === 'payment_proof') {
      const payChk = checks.find((c) => c.id === 'invoice-vs-payments');
      if (payChk?.status === 'overpaid') {
        status = 'exception';
        statusLabel = 'Overpaid';
      } else {
        statusLabel = 'Matched';
        footerLeft = `${payments.length} credit(s)`;
      }
    }

    return {
      id: doc.id,
      docType: spec.type,
      slotClass: spec.slotClass,
      doc,
      isMissing: false,
      missingFlagged: false,
      title: doc.title,
      status,
      values: {
        kicker: doc.code,
        statusLabel,
        amount: doc.extractedAmountPaise !== null ? formatINR(doc.extractedAmountPaise) : 'Context',
        body: doc.summary,
        footerLeft: doc.extractionLabel || footerLeft,
        footerRight: doc.issuedDate || 'Date missing',
      },
    };
  });
}

export function DeskGrid({
  caseRecord,
  nodes,
  selectedDocId,
  onSelectDoc,
  reconcileSeqNonce,
  challanLabelVisible,
  onSaveDecision,
  prefersReduced,
  isMobile,
  tabHidden,
}) {
  const [stageEl, setStageEl] = useState(null);
  const slotRefs = useRef({});
  const buttonRefs = useRef({});
  const noteInputRef = useRef(null);

  const discrepancies = caseRecord.reconciliation?.discrepancies || [];
  const challanDisc = discrepancies.find(
    (d) => d.id === 'disc-delivery-shortfall' || d.id === 'disc-delivery-excess'
  );

  const [noteDraft, setNoteDraft] = useState(challanDisc?.note || '');
  const [noteError, setNoteError] = useState('');
  const [editingDecision, setEditingDecision] = useState(false);
  const [savingDecision, setSavingDecision] = useState(false);
  const [saveError, setSaveError] = useState('');

  const challanMeta = getDiscrepancyDecisionMeta(challanDisc?.decision);
  const showDecisionControls = !challanMeta.isSaved || editingDecision;

  useEffect(() => {
    setNoteDraft(challanDisc?.note || '');
    setNoteError('');
    setSaveError('');
  }, [caseRecord.id, challanDisc?.note]);

  useEffect(() => {
    setEditingDecision(false);
  }, [caseRecord.id]);

  async function handleDecisionClick(decision) {
    if (!challanDisc || !onSaveDecision || savingDecision) return;
    setNoteError('');
    setSaveError('');
    setSavingDecision(true);
    try {
      const outcome = await submitDiscrepancyDecision({
        discrepancyId: challanDisc.id,
        decision,
        rawNote: noteDraft,
        isSaving: false,
        onSaveDecision,
      });
      if (outcome.noteError) {
        setNoteError(outcome.noteError);
        noteInputRef.current?.focus();
      } else if (outcome.saveError) {
        setSaveError(outcome.saveError);
      } else if (outcome.ok) {
        setEditingDecision(false);
        setNoteDraft(outcome.note);
      }
    } finally {
      setSavingDecision(false);
    }
  }

  function handleStepFocus(idx, delta) {
    const nextIdx = Math.max(0, Math.min(nodes.length - 1, idx + delta));
    const target = nodes[nextIdx];
    if (!target) return;
    onSelectDoc(target.id);
    buttonRefs.current[target.id]?.focus();
  }

  return (
    <div className="desk-canvas-stage" ref={setStageEl}>
      <DeskPathwaysSvg
        stageEl={stageEl}
        slotRefs={slotRefs}
        documents={caseRecord.documents}
        checks={caseRecord.reconciliation?.checks || []}
        discrepancies={discrepancies}
        payments={caseRecord.payments}
        runSeqNonce={reconcileSeqNonce}
        prefersReduced={prefersReduced}
        isMobile={isMobile}
        tabHidden={tabHidden}
      />

      <div className="desk-nodes-grid" role="group" aria-label="Evidence document pathway nodes">
        {nodes.map((node, index) => (
          <GlassDocCard
            key={node.id}
            docId={node.id}
            docType={node.docType}
            title={node.title}
            values={node.values}
            status={node.status}
            variant="desk"
            selected={selectedDocId === node.id}
            missingFlagged={node.missingFlagged}
            slotClassName={node.slotClass}
            tabHidden={tabHidden}
            slotRef={(el) => {
              if (el) slotRefs.current[node.docType] = el;
              else delete slotRefs.current[node.docType];
            }}
            buttonRef={(el) => {
              if (el) buttonRefs.current[node.id] = el;
              else delete buttonRefs.current[node.id];
            }}
            onSelect={onSelectDoc}
            onMovePrev={() => handleStepFocus(index, -1)}
            onMoveNext={() => handleStepFocus(index, 1)}
          />
        ))}
      </div>

      {challanDisc && challanDisc.variancePaise > 0 && challanLabelVisible && (
        <div
          className={`desk-discrepancy-callout desk-discrepancy-callout--${challanDisc.decision}`}
          data-challan-callout={challanDisc.id}
          role="region"
          aria-label="Challan discrepancy review"
        >
          <div className="desk-discrepancy-callout__head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <AlertTriangle size={15} color="#FFB020" aria-hidden="true" />
              <strong className="mono" style={{ color: '#ffd98e' }}>
                {formatINR(challanDisc.variancePaise)} difference:{' '}
                {challanMeta.displayLabel}
              </strong>
            </div>
            <span
              data-desk-disc-badge={challanDisc.id}
              className={`desk-field-badge ${challanMeta.deskBadgeClass}`}
            >
              {challanMeta.isSaved ? challanMeta.badgeLabel : challanDisc.decision}
            </span>
          </div>

          {showDecisionControls ? (
            <div className="desk-discrepancy-callout__controls" data-desk-disc-controls={challanDisc.id}>
              <input
                ref={noteInputRef}
                type="text"
                maxLength={MAX_FREE_TEXT_LENGTH}
                disabled={savingDecision}
                className="field-input desk-discrepancy-callout__note"
                placeholder="Reviewer note (required for Ignore, max 500 chars)..."
                aria-label="Discrepancy reviewer note"
                value={noteDraft}
                onChange={(e) => {
                  setNoteDraft(e.target.value);
                  if (noteError && e.target.value.trim()) setNoteError('');
                }}
              />

              <div className="btn-group">
                <button
                  type="button"
                  disabled={savingDecision}
                  className={`btn btn--compact${challanDisc.decision === 'confirm' ? ' btn--amber' : ''}`}
                  onClick={() => handleDecisionClick('confirm')}
                >
                  {savingDecision ? 'Saving…' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={savingDecision}
                  className={`btn btn--compact${challanDisc.decision === 'dispute' ? ' btn--primary' : ''}`}
                  onClick={() => handleDecisionClick('dispute')}
                >
                  {savingDecision ? 'Saving…' : 'Dispute'}
                </button>
                <button
                  type="button"
                  disabled={savingDecision}
                  className={`btn btn--compact${challanDisc.decision === 'ignore' ? ' btn--danger' : ''}`}
                  onClick={() => handleDecisionClick('ignore')}
                >
                  {savingDecision ? 'Saving…' : 'Ignore'}
                </button>
                {editingDecision && (
                  <button
                    type="button"
                    disabled={savingDecision}
                    className="btn btn--compact"
                    onClick={() => {
                      setEditingDecision(false);
                      setNoteDraft(challanDisc?.note || '');
                      setNoteError('');
                      setSaveError('');
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div
              className="desk-discrepancy-callout__controls"
              data-desk-disc-saved={challanDisc.id}
              style={{ justifyContent: 'space-between' }}
            >
              <div className="field-hint" style={{ color: 'var(--dd-ink-secondary)' }}>
                <strong>Review decision: {challanMeta.displayLabel}</strong>
                {challanDisc.note ? ` · Note: ${challanDisc.note}` : ' · No reviewer note added.'}
              </div>
              <button
                type="button"
                className="btn btn--compact"
                data-desk-change-decision={challanDisc.id}
                onClick={() => {
                  setNoteDraft(challanDisc?.note || '');
                  setEditingDecision(true);
                }}
              >
                Change Decision
              </button>
            </div>
          )}

          {(noteError || saveError) && (
            <div className="desk-discrepancy-callout__error" role="alert">
              {saveError || noteError}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
