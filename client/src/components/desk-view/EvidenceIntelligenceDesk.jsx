import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { formatINR } from '@shared/constants/money.js';
import { HelpTooltip } from '../common/HelpTooltip.jsx';
import { useTabHidden } from '../glass/GlassDocCard.jsx';
import {
  getDocumentVerificationSummary,
  getValidationGateState,
} from '../../utils/extractionStatus.js';
import { buildDeskNodes, DeskGrid } from './DeskGrid.jsx';
import { TelemetryBarChart } from './TelemetryBarChart.jsx';
import { TelemetryDonut } from './TelemetryDonut.jsx';

export function EvidenceIntelligenceDesk({
  caseRecord,
  selectedDocId,
  onSelectDoc,
  onSaveDecision,
  onChecklistAction,
  reconcileRunNonce,
  prefersReduced,
  isMobile,
}) {
  const tabHidden = useTabHidden();
  const { financials, evidence, reconciliation } = caseRecord;
  const nodes = useMemo(() => buildDeskNodes(caseRecord), [caseRecord]);

  const challanDisc = (reconciliation?.discrepancies || []).find(
    (d) => d.id === 'disc-delivery-shortfall' || d.id === 'disc-delivery-excess'
  );
  const hasSavedDecision = Boolean(challanDisc && challanDisc.decision !== 'pending');

  const [calloutRevealed, setCalloutRevealed] = useState(hasSavedDecision);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [openChecklistBucket, setOpenChecklistBucket] = useState(null);
  const effectiveRunNonce = reconcileRunNonce || 0;

  const claimedRef = useRef(null);
  const discrepancyRef = useRef(null);
  const undisputedRef = useRef(null);

  useEffect(() => {
    setCalloutRevealed(hasSavedDecision);
  }, [caseRecord.id]); // Reset sequence playback when switching cases

  useEffect(() => {
    if (hasSavedDecision) {
      setCalloutRevealed(true);
    }
  }, [hasSavedDecision]);

  // Reveal Challan discrepancy review callout right when Link 2 reaches Challan (~720ms)
  useEffect(() => {
    if (effectiveRunNonce === 0) return undefined;
    if (prefersReduced || isMobile) {
      setCalloutRevealed(true);
      return undefined;
    }
    setCalloutRevealed(false);
    const timer = setTimeout(() => {
      setCalloutRevealed(true);
    }, 720);
    return () => clearTimeout(timer);
  }, [effectiveRunNonce, prefersReduced, isMobile]);

  // rAF count-up directly mutating balance DOM textContent (zero React state per frame)
  useEffect(() => {
    const claimedTarget = financials.invoiceBalanceClaimedPaise ?? 0;
    const discTarget = financials.discrepancyUnderReviewPaise ?? 0;
    const undisputedTarget = financials.undisputedDeliveredBalancePaise;

    function writeExact() {
      if (claimedRef.current) claimedRef.current.textContent = formatINR(claimedTarget);
      if (discrepancyRef.current) discrepancyRef.current.textContent = formatINR(discTarget);
      if (undisputedRef.current) {
        undisputedRef.current.textContent =
          undisputedTarget !== null ? formatINR(undisputedTarget) : 'Withheld (Missing POD)';
      }
    }

    if (effectiveRunNonce === 0 || prefersReduced) {
      writeExact();
      return undefined;
    }

    let startTs = null;
    let rafId = 0;
    const durationMs = 760;

    function tick(now) {
      if (startTs === null) startTs = now;
      const rawT = Math.min((now - startTs) / durationMs, 1);
      const eased = 1 - Math.pow(1 - rawT, 3);

      if (claimedRef.current) {
        claimedRef.current.textContent = formatINR(Math.round(claimedTarget * eased));
      }
      if (discrepancyRef.current) {
        discrepancyRef.current.textContent = formatINR(Math.round(discTarget * eased));
      }
      if (undisputedRef.current) {
        undisputedRef.current.textContent =
          undisputedTarget !== null
            ? formatINR(Math.round(undisputedTarget * eased))
            : 'Withheld (Missing POD)';
      }

      if (rawT < 1) {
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
    effectiveRunNonce,
    prefersReduced,
    financials.invoiceBalanceClaimedPaise,
    financials.discrepancyUnderReviewPaise,
    financials.undisputedDeliveredBalancePaise,
  ]);

  const activeNodeId = selectedDocId || null;
  const openDiscrepancyCount = (reconciliation?.discrepancies || []).filter(
    (d) => d.decision === 'pending' || d.decision === 'dispute'
  ).length;
  const gate = getValidationGateState(caseRecord);
  const needsConfirmItems = gate.needsReviewFields.map((f) => ({
    id: `confirm-field-${f.id}`,
    label: `${f.label} (${f.value ?? 'Empty'})`,
    reason: f.reviewReason || 'Requires human confirmation.',
  }));
  const receivedNodes = nodes.filter((n) => !n.isMissing && n.doc);
  const docVerification = getDocumentVerificationSummary(caseRecord);
  const hasDueDateMissing = !caseRecord.dueDate;

  return (
    <section
      className={`desk-stage-shell desk-stage-shell--sidebar${tabHidden ? ' desk-tab-hidden' : ''}`}
      aria-label="Evidence Intelligence Desk"
    >
      <div className="desk-stage-header">
        <div>
          <strong className="desk-stage-title">Evidence Desk</strong>
          <div className="field-hint">
            Click any card to inspect citations
          </div>
        </div>

        <div className="btn-group">
          {hasDueDateMissing && (
            <span className="status-chip status-chip--review" data-desk-due-flag>
              <AlertTriangle size={12} aria-hidden="true" />
              <span>Due: not established</span>
            </span>
          )}
          <span
            className={`status-chip ${
              openDiscrepancyCount > 0 ? 'status-chip--review' : 'status-chip--paid'
            }`}
          >
            {openDiscrepancyCount > 0
              ? `${openDiscrepancyCount} Review Gate(s)`
              : 'Clean Chain'}
          </span>
        </div>
      </div>

      {/* Interactive Document Graph & Pathways */}
      <div className="desk-col-center desk-col-center--compact">
        <DeskGrid
          caseRecord={caseRecord}
          nodes={nodes}
          selectedDocId={activeNodeId}
          onSelectDoc={onSelectDoc}
          reconcileSeqNonce={effectiveRunNonce}
          challanLabelVisible={calloutRevealed}
          onSaveDecision={onSaveDecision}
          prefersReduced={prefersReduced}
          isMobile={isMobile}
          tabHidden={tabHidden}
        />
      </div>

      {/* 3 Deterministic Balances */}
      <div className="desk-glass-card desk-glass-panel--blur" data-desk-balances>
        <div className="desk-glass-card__title">Calculated Balances</div>

        <div className="desk-telemetry-stat">
          <span>Invoice balance (claimed)</span>
          <strong
            ref={claimedRef}
            data-balance-claimed
            className="mono"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {formatINR(financials.invoiceBalanceClaimedPaise ?? 0)}
          </strong>
        </div>

        <div className="desk-telemetry-stat">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span>Under review (discrepancy)</span>
            <HelpTooltip entryId="difference-not-deducted" label="Under review" />
          </span>
          <strong
            ref={discrepancyRef}
            data-balance-discrepancy
            className="mono"
            style={{
              fontVariantNumeric: 'tabular-nums',
              color:
                (financials.discrepancyUnderReviewPaise ?? 0) > 0
                  ? 'var(--dd-amber-soft)'
                  : undefined,
            }}
          >
            {formatINR(financials.discrepancyUnderReviewPaise ?? 0)}
          </strong>
        </div>

        <div className="desk-telemetry-stat">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span>Undisputed delivered (info)</span>
            <HelpTooltip entryId="claimed-vs-undisputed" label="Undisputed delivered balance" />
          </span>
          <strong
            ref={undisputedRef}
            data-balance-undisputed
            className="mono"
            style={{
              fontVariantNumeric: 'tabular-nums',
              color:
                financials.undisputedDeliveredBalancePaise !== null
                  ? 'var(--dd-emerald)'
                  : 'var(--dd-ink-muted)',
            }}
          >
            {financials.undisputedDeliveredBalancePaise !== null
              ? formatINR(financials.undisputedDeliveredBalancePaise)
              : 'Withheld (Missing POD)'}
          </strong>
        </div>
      </div>

      {/* Closed-by-default Insights Accordion */}
      <div className="desk-insights-accordion">
        <button
          type="button"
          className="desk-insights-trigger"
          data-desk-insights-toggle
          aria-expanded={insightsOpen}
          aria-controls="desk-insights-content"
          onClick={() => setInsightsOpen((prev) => !prev)}
        >
          <span className="desk-insights-trigger__label">
            {insightsOpen ? (
              <ChevronDown size={14} aria-hidden="true" />
            ) : (
              <ChevronRight size={14} aria-hidden="true" />
            )}
            <span>Insights</span>
          </span>
          <span className="field-hint mono">
            {docVerification.verifiedDocs}/{docVerification.totalDocs} verified ·{' '}
            {evidence.missing.length} missing
          </span>
        </button>

        {insightsOpen && (
          <div id="desk-insights-content" className="desk-insights-body" data-desk-insights-body>
            <div className="desk-glass-card">
              <div className="desk-glass-card__title">Documents Verified</div>
              <TelemetryDonut
                verifiedDocs={docVerification.verifiedDocs}
                totalDocs={docVerification.totalDocs}
                verifiedPct={docVerification.verifiedPct}
              />
            </div>

            <div className="desk-glass-card">
              <div className="desk-glass-card__title">Amounts Breakdown</div>
              <TelemetryBarChart financials={financials} />
            </div>

            <div className="desk-glass-card">
              <div className="desk-glass-card__title">Evidence Checklist</div>
              <div className="desk-checklist-pills">
                <button
                  type="button"
                  disabled={evidence.received.length === 0}
                  data-checklist-chip="received"
                  aria-expanded={evidence.received.length > 0 && openChecklistBucket === 'received'}
                  className={`desk-checklist-btn ${
                    evidence.received.length === 0 ? 'desk-checklist-btn--clear' : ''
                  }`}
                  onClick={() =>
                    setOpenChecklistBucket((prev) => (prev === 'received' ? null : 'received'))
                  }
                >
                  <span className="desk-checklist-btn__top">
                    <span>Received</span>
                    <strong className="mono">{evidence.received.length}</strong>
                  </span>
                  <span className="desk-checklist-btn__hint">
                    {evidence.received.length === 0
                      ? 'All clear'
                      : 'Open a received document on the desk'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={evidence.missing.length === 0}
                  data-checklist-chip="missing"
                  aria-expanded={evidence.missing.length > 0 && openChecklistBucket === 'missing'}
                  className={`desk-checklist-btn ${
                    evidence.missing.length === 0
                      ? 'desk-checklist-btn--clear'
                      : 'desk-checklist-btn--danger'
                  }`}
                  onClick={() =>
                    setOpenChecklistBucket((prev) => (prev === 'missing' ? null : 'missing'))
                  }
                >
                  <span className="desk-checklist-btn__top">
                    <span>Missing</span>
                    <strong className="mono">{evidence.missing.length}</strong>
                  </span>
                  <span className="desk-checklist-btn__hint">
                    {evidence.missing.length === 0
                      ? 'All clear'
                      : 'See missing document types & upload'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={evidence.conflicting.length === 0}
                  data-checklist-chip="conflicting"
                  className={`desk-checklist-btn ${
                    evidence.conflicting.length === 0
                      ? 'desk-checklist-btn--clear'
                      : 'desk-checklist-btn--amber'
                  }`}
                  onClick={() => onChecklistAction?.('reconcile_decision')}
                >
                  <span className="desk-checklist-btn__top">
                    <span>Conflicting</span>
                    <strong className="mono">{evidence.conflicting.length}</strong>
                  </span>
                  <span className="desk-checklist-btn__hint">
                    {evidence.conflicting.length === 0
                      ? 'All clear'
                      : 'Go to Reconcile discrepancy decision'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={needsConfirmItems.length === 0}
                  data-checklist-chip="needs_confirmation"
                  className={`desk-checklist-btn ${
                    needsConfirmItems.length === 0
                      ? 'desk-checklist-btn--clear'
                      : 'desk-checklist-btn--amber'
                  }`}
                  onClick={() => onChecklistAction?.('extract_review')}
                >
                  <span className="desk-checklist-btn__top">
                    <span>Needs confirmation</span>
                    <strong className="mono">{needsConfirmItems.length}</strong>
                  </span>
                  <span className="desk-checklist-btn__hint">
                    {needsConfirmItems.length === 0
                      ? 'All clear'
                      : 'Review first pending field on Extract'}
                  </span>
                </button>
              </div>

              {openChecklistBucket === 'received' && evidence.received.length > 0 && (
                <div className="desk-checklist-items" data-checklist-received-list>
                  <div className="field-hint">Select a received document to inspect on the desk:</div>
                  <div className="btn-group">
                    {receivedNodes.length > 0
                      ? receivedNodes.map((node) => (
                          <button
                            key={node.id}
                            type="button"
                            className="btn btn--compact"
                            data-checklist-select-doc={node.id}
                            onClick={() => onSelectDoc?.(node.id)}
                          >
                            {node.doc.title} ({node.doc.code})
                          </button>
                        ))
                      : evidence.received.map((item) => (
                          <span key={item.id} className="desk-mini-pill">
                            {item.label}
                          </span>
                        ))}
                  </div>
                </div>
              )}

              {openChecklistBucket === 'missing' && evidence.missing.length > 0 && (
                <div className="desk-checklist-items" data-checklist-missing-list>
                  {evidence.missing.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span className="field-hint">
                        • <strong>{item.label}:</strong> {item.reason}
                      </span>
                      <button
                        type="button"
                        className="btn btn--compact btn--primary"
                        data-checklist-upload-missing={item.id}
                        onClick={() => onChecklistAction?.('upload')}
                      >
                        Upload it
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
