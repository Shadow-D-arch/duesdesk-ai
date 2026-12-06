import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Play } from 'lucide-react';
import { formatINR } from '@shared/constants/money.js';
import { useTabHidden } from '../glass/GlassDocCard.jsx';
import {
  getDocumentVerificationSummary,
  getValidationGateState,
} from '../../utils/extractionStatus.js';
import { formatTimestampLocal } from '../../utils/localDate.js';
import { buildDeskNodes, DeskGrid } from './DeskGrid.jsx';
import { DeskInspectorPanel } from './DeskInspectorPanel.jsx';
import { TelemetryBarChart } from './TelemetryBarChart.jsx';
import { TelemetryDonut } from './TelemetryDonut.jsx';

export function EvidenceIntelligenceDesk({
  caseRecord,
  selectedDocId,
  onSelectDoc,
  onSaveDecision,
  onGoToValidate,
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

  const [localRunNonce, setLocalRunNonce] = useState(0);
  const [calloutRevealed, setCalloutRevealed] = useState(hasSavedDecision);
  const effectiveRunNonce = localRunNonce + (reconcileRunNonce || 0);

  const claimedRef = useRef(null);
  const discrepancyRef = useRef(null);
  const undisputedRef = useRef(null);

  useEffect(() => {
    setLocalRunNonce(0);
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

  const selectedNode =
    nodes.find((n) => n.id === selectedDocId) ||
    nodes.find((n) => n.status === 'exception') ||
    nodes[0] ||
    null;

  const activeNodeId = selectedNode?.id || null;
  const openDiscrepancyCount = (reconciliation?.discrepancies || []).filter(
    (d) => d.decision === 'pending' || d.decision === 'dispute'
  ).length;
  const gate = getValidationGateState(caseRecord);
  const needsConfirmItems = gate.needsReviewFields.map((f) => ({
    id: `confirm-field-${f.id}`,
    label: `${f.label} (${f.value ?? 'Empty'})`,
    reason: f.reviewReason || 'Requires human confirmation.',
  }));
  const docVerification = getDocumentVerificationSummary(caseRecord);
  const hasDueDateMissing = !caseRecord.dueDate;

  return (
    <section
      className={`desk-stage-shell${tabHidden ? ' desk-tab-hidden' : ''}`}
      aria-label="Evidence Intelligence Desk spatial canvas"
    >
      <div className="desk-stage-header">
        <div>
          <strong className="desk-stage-title">
            Evidence Intelligence Desk · Interactive Case Graph
          </strong>
          <div className="field-hint">
            Teal = matched · Amber = exception / needs review · Dashed grey = missing artifact · Click any card to inspect citations
          </div>
        </div>

        <div className="btn-group">
          {hasDueDateMissing && (
            <span className="status-chip status-chip--review" data-desk-due-flag>
              <AlertTriangle size={12} aria-hidden="true" />
              <span>Due date: Needs review (not guessed)</span>
            </span>
          )}
          <button
            type="button"
            className="btn btn--primary btn--compact"
            data-run-reconciliation
            disabled={gate.blocked}
            title={
              gate.blocked
                ? gate.gateMessage
                : 'Play reconciliation sequence'
            }
            onClick={() => setLocalRunNonce((n) => n + 1)}
          >
            <Play size={13} aria-hidden="true" />
            <span>
              {gate.needsReviewCount > 0
                ? `${gate.needsReviewCount} field(s) need review`
                : gate.blocked
                  ? `Confirm ${gate.awaitingConfirmCount} field(s) first`
                  : 'Run reconciliation'}
            </span>
          </button>
          {gate.blocked && onGoToValidate && (
            <button
              type="button"
              className="btn btn--amber btn--compact"
              onClick={onGoToValidate}
            >
              Validate Fields
            </button>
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

      <div className="desk-main-layout">
        {/* Left Peripheral Column: Balances (blur 1), Donut (blur 2), Amounts Chart (blur 3) */}
        <div className="desk-col-left">
          <div className="desk-glass-card desk-glass-panel--blur">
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
              <span>Under review (discrepancy)</span>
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
              <span>Undisputed delivered (info)</span>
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

            <span className="field-hint">
              Informational only — delivery variances are never auto-deducted from invoice balance.
            </span>
          </div>

          <div className="desk-glass-card desk-glass-panel--blur">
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
        </div>

        {/* Center Glass Desk Grid (PO -> Invoice -> Challan -> Payment proof) */}
        <div className="desk-col-center">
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

        {/* Right-hand Document Inspector Panel (blur 4) */}
        <div className="desk-col-right">
          <DeskInspectorPanel caseRecord={caseRecord} selectedNode={selectedNode} />
        </div>
      </div>

      {/* Bottom Peripheral Strip: Evidence Checklist + Timeline (solid translucent, no backdrop-filter) */}
      <div className="desk-bottom-strip">
        <div className="desk-glass-card">
          <div className="desk-glass-card__title">Evidence Checklist</div>
          <div className="desk-checklist-pills">
            <span className="desk-mini-pill">
              Received <strong className="mono">{evidence.received.length}</strong>
            </span>
            <span className="desk-mini-pill">
              Missing{' '}
              <strong
                className="mono"
                style={{ color: evidence.missing.length ? 'var(--dd-danger-soft)' : undefined }}
              >
                {evidence.missing.length}
              </strong>
            </span>
            <span className="desk-mini-pill">
              Conflicting{' '}
              <strong
                className="mono"
                style={{ color: evidence.conflicting.length ? 'var(--dd-amber-soft)' : undefined }}
              >
                {evidence.conflicting.length}
              </strong>
            </span>
            <span className="desk-mini-pill">
              Needs confirmation <strong className="mono">{needsConfirmItems.length}</strong>
            </span>
          </div>
          {(evidence.missing.length > 0 || needsConfirmItems.length > 0) && (
            <div className="desk-checklist-items">
              {[...evidence.missing, ...needsConfirmItems].slice(0, 3).map((item) => (
                <div key={item.id} className="field-hint">
                  • <strong>{item.label}:</strong> {item.reason}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="desk-glass-card">
          <div className="desk-glass-card__title">Case Activity Timeline</div>
          <div className="desk-timeline-list">
            {(caseRecord.timeline || []).slice(0, 3).map((evt) => (
              <div key={evt.id} className="desk-timeline-row">
                <span className="field-hint mono">
                  {formatTimestampLocal(evt.timestamp, { includeTime: false })}
                </span>
                <span style={{ fontSize: 12 }}>{evt.description}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
