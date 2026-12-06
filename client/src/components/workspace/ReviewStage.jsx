import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  RefreshCw,
} from 'lucide-react';
import { isSafeOfficialGuidanceUrl } from '@shared/schemas/inputValidation.js';
import { getValidationGateState } from '../../utils/extractionStatus.js';
import { formatTimestampLocal, todayLocalISO } from '../../utils/localDate.js';
import {
  buildGuidanceViewModel,
  buildPrintableReportHtml,
  buildRecoveryReportModel,
  canApproveDraft,
  detectDraftAmountMismatch,
  getReminderAmountOptions,
} from '../../utils/recoveryReport.js';
import { BalanceSummaryCards } from '../common/BalanceSummaryCards.jsx';
import { RecoveryReportView } from './RecoveryReportView.jsx';
import { TimelineRemindersPanel } from './TimelineRemindersPanel.jsx';

export function ReviewStage({
  caseRecord,
  paymentCountUpNonce = 0,
  prefersReduced = false,
  stageHeadingRef = null,
  fetchingGuidance = false,
  guidanceProgress = null,
  onUpdateRegistrationStatus,
  onFetchGuidance,
  onSelectReminderAmount,
  onUpdateDraft,
  onRegenerateDraft,
  onApproveDraft,
  onRecordPayment,
  onRecordFollowUp,
  onUpdateFollowUpAndStatus,
}) {
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [approvePulse, setApprovePulse] = useState(false);
  const [confirmRegenOpen, setConfirmRegenOpen] = useState(false);

  const hasOverdueFollowUp = Boolean(
    caseRecord.nextFollowUpDate &&
      caseRecord.nextFollowUpDate < todayLocalISO() &&
      caseRecord.status !== 'Paid' &&
      caseRecord.status !== 'Closed'
  );
  const [trackingOpen, setTrackingOpen] = useState(hasOverdueFollowUp);

  useEffect(() => {
    setTrackingOpen(hasOverdueFollowUp);
  }, [caseRecord.id]);

  const amountOptions = getReminderAmountOptions(caseRecord);
  const selectedOption = amountOptions.find(
    (o) => o.id === caseRecord.reminderAmountChoice && !o.disabled
  );
  const canApprove = canApproveDraft(caseRecord);
  const amountMismatchWarning = detectDraftAmountMismatch(
    caseRecord.reminderDraft,
    caseRecord
  );
  const guidanceSlot = buildGuidanceViewModel(caseRecord);

  function handleDownloadPrintableHtml() {
    const gate = getValidationGateState(caseRecord);
    const report = buildRecoveryReportModel(caseRecord, gate);
    const html = buildPrintableReportHtml(caseRecord, report);

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${caseRecord.id}-recovery-report.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleCopyDraft() {
    const text = caseRecord.reminderDraft || '';
    if (!text.trim()) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }

  function handleDownloadDraftTxt() {
    const text = caseRecord.reminderDraft || '';
    if (!text.trim()) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${caseRecord.id}-reminder-draft.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleApproveClick() {
    if (!canApprove) return;
    onApproveDraft();
    if (!prefersReduced) {
      setApprovePulse(true);
      setTimeout(() => setApprovePulse(false), 900);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }} className="stage-reveal">
      <BalanceSummaryCards
        financials={caseRecord.financials}
        animateNonce={paymentCountUpNonce}
        prefersReduced={prefersReduced}
      />

      <div className="review-focus-stack">
        <section className="panel print-report" aria-labelledby="recovery-report-heading">
          <div className="panel__head">
            <div>
              <h2
                className="panel__title"
                id="recovery-report-heading"
                ref={stageHeadingRef}
                tabIndex={-1}
              >
                5. Structured 10-Section Recovery Report
              </h2>
              <p className="panel__sub">
                Generated deterministically from confirmed case data &amp; integer-paise engines.
              </p>
            </div>
            <div className="btn-group no-print">
              <button
                type="button"
                className="btn btn--compact"
                onClick={handleDownloadPrintableHtml}
              >
                <FileDown size={14} aria-hidden="true" />
                <span>Export HTML</span>
              </button>
            </div>
          </div>

          <RecoveryReportView caseRecord={caseRecord} />
        </section>

          <div
            className="recon-check-card no-print"
            data-registration-status-control
            style={{ padding: '12px 14px', gap: 8 }}
          >
            <div>
              <label
                htmlFor="supplier-registration-status"
                className="field-label"
                style={{ display: 'block', marginBottom: 4 }}
              >
                Supplier MSME / Udyam Registration Status
              </label>
              <p className="field-hint">
                Informational only — DuesDesk does not determine statutory eligibility. Applies only if registration is confirmed by you.
              </p>
            </div>
            <select
              id="supplier-registration-status"
              className="field-select"
              data-supplier-registration-status
              value={caseRecord.supplierRegistrationStatus || 'not_confirmed'}
              onChange={(e) => onUpdateRegistrationStatus?.(e.target.value)}
            >
              <option value="not_confirmed">Not confirmed (default)</option>
              <option value="user_confirms_registered_micro_or_small">
                Confirmed by you: Registered Micro or Small enterprise (Udyam)
              </option>
              <option value="not_applicable">Not applicable</option>
            </select>
          </div>

          <section
            className="panel no-print"
            data-procedural-guidance-card
            aria-labelledby="procedural-guidance-heading"
            style={{ borderColor: 'var(--dd-teal-border)' }}
          >
            <div className="panel__head">
              <div>
                <h3 className="panel__title" id="procedural-guidance-heading">
                  Procedural guidance
                </h3>
                <p className="panel__sub">
                  Official government pages fetched via Olostep on your request · Informational, not legal advice
                </p>
              </div>
              <button
                type="button"
                className="btn btn--primary btn--compact"
                data-fetch-guidance-btn
                disabled={fetchingGuidance}
                onClick={() => onFetchGuidance?.()}
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>
                  {fetchingGuidance
                    ? guidanceProgress?.label || 'Fetching 1 of 4...'
                    : 'Fetch official guidance'}
                </span>
              </button>
            </div>

            {fetchingGuidance && (
              <div
                className="policy-banner"
                role="status"
                data-guidance-progress
                style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}
              >
                <strong>{guidanceProgress?.label || 'Fetching 1 of 4...'}</strong>
                <span className="field-hint">
                  Official portals can be slow (up to ~45s per source)
                </span>
              </div>
            )}

            {guidanceSlot.isPlaceholder ? (
              <div
                className="recon-check-card"
                style={{ padding: '10px 12px', gap: 4 }}
                data-guidance-card-empty
              >
                <p className="report-section__body">{guidanceSlot.text}</p>
                <span className="field-hint">
                  Click &quot;Fetch official guidance&quot; to retrieve excerpts from whitelisted .gov.in / .nic.in sources. {guidanceSlot.disclaimer}.
                </span>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }} data-guidance-card-list>
                {(guidanceSlot.items || []).map((item, idx) => {
                  const chipClass =
                    item.status === 'live'
                      ? 'status-chip--paid'
                      : item.status === 'cached'
                        ? 'status-chip--awaiting'
                        : item.status === 'no_relevant_passage'
                          ? 'status-chip--review'
                          : 'status-chip--followup';

                  return (
                    <article
                      key={item.topicId || idx}
                      className="recon-check-card"
                      data-guidance-card-item={item.topicId || idx}
                      style={{
                        padding: '10px 12px',
                        gap: 6,
                        borderColor:
                          item.status === 'unavailable'
                            ? 'var(--dd-danger-border)'
                            : item.status === 'no_relevant_passage'
                              ? 'var(--dd-amber-border)'
                              : 'var(--dd-teal-border)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13 }}>{item.sourceTitle}</strong>
                        <span className={`status-chip ${chipClass}`} data-guidance-item-status={item.topicId || idx}>
                          {item.statusLabel}
                        </span>
                      </div>

                      {item.excerpt ? (
                        <p className="report-section__body" style={{ whiteSpace: 'pre-wrap' }} data-guidance-item-excerpt={item.topicId || idx}>
                          {item.excerpt}
                        </p>
                      ) : (
                        <p className="field-hint" style={{ color: 'var(--dd-ink-secondary)' }} data-guidance-item-message={item.topicId || idx}>
                          {item.message}
                        </p>
                      )}

                      <div
                        className="field-hint mono"
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: '4px 10px',
                          wordBreak: 'break-all',
                        }}
                      >
                        {isSafeOfficialGuidanceUrl(item.sourceUrl) ? (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: 'var(--dd-teal)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <span>{item.sourceUrl}</span>
                            <ExternalLink size={11} aria-hidden="true" />
                          </a>
                        ) : (
                          <span>Official link blocked by security policy</span>
                        )}
                        <span>· Retrieved: {item.retrievedAtDisplay}</span>
                        <span>· {item.disclaimer}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel panel--amber no-print" aria-labelledby="reminder-draft-heading">
            <div className="panel__head">
              <div>
                <h3 className="panel__title" id="reminder-draft-heading">
                  10. Human-Approved Payment Reminder Draft
                </h3>
                <p className="panel__sub">
                  Deterministic neutral template. Approving logs local readiness only — DuesDesk never sends messages automatically.
                </p>
              </div>

              <span
                data-draft-approval-status
                className={`status-chip ${
                  caseRecord.draftApproved ? 'status-chip--paid' : 'status-chip--review'
                }`}
              >
                {caseRecord.draftApproved
                  ? `Approved by you (not sent)${caseRecord.draftApprovedAt ? ` · ${formatTimestampLocal(caseRecord.draftApprovedAt)}` : ''}`
                  : 'Draft'}
              </span>
            </div>

            <fieldset
              style={{
                border: '1px solid var(--dd-border-glass)',
                borderRadius: 'var(--dd-radius-sm)',
                padding: '10px 12px',
                display: 'grid',
                gap: 8,
                margin: 0,
              }}
            >
              <legend className="field-label" style={{ padding: '0 4px' }}>
                Select amount to request (required before approval)
              </legend>

              {amountOptions.map((opt) => {
                const checked = caseRecord.reminderAmountChoice === opt.id && !opt.disabled;
                return (
                  <label
                    key={opt.id}
                    style={{
                      display: 'grid',
                      gap: 2,
                      cursor: opt.disabled ? 'not-allowed' : 'pointer',
                      opacity: opt.disabled ? 0.6 : 1,
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                      <input
                        type="radio"
                        name={`reminder-amount-${caseRecord.id}`}
                        value={opt.id}
                        checked={checked}
                        disabled={opt.disabled}
                        data-reminder-amount-option={opt.id}
                        onChange={() => onSelectReminderAmount(opt.id)}
                      />
                      <span className="mono">{opt.label}</span>
                    </span>
                    {opt.disabled && opt.disabledReason && (
                      <span className="field-hint" style={{ paddingLeft: 22 }}>
                        {opt.disabledReason}
                      </span>
                    )}
                  </label>
                );
              })}
            </fieldset>

            {caseRecord.reminderDraftStale && (
              <div
                className="panel panel--amber"
                role="alert"
                data-draft-stale-warning
                style={{ padding: 11, gap: 8 }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 260px' }}>
                    <AlertTriangle size={15} color="#FFB020" aria-hidden="true" />
                    <span style={{ fontSize: 12.5 }}>
                      Balances changed since this draft was written. Review the amounts below, or click &apos;Regenerate from current figures&apos;.
                    </span>
                  </div>
                  {onRegenerateDraft && !confirmRegenOpen && (
                    <button
                      type="button"
                      className="btn btn--amber btn--compact"
                      data-regenerate-draft
                      onClick={() => setConfirmRegenOpen(true)}
                    >
                      <RefreshCw size={12} aria-hidden="true" />
                      <span>Regenerate from current figures</span>
                    </button>
                  )}
                </div>

                {confirmRegenOpen && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                      paddingTop: 6,
                      borderTop: '1px solid rgba(255, 176, 32, 0.25)',
                    }}
                  >
                    <span className="field-hint" style={{ color: 'var(--dd-amber-soft)' }}>
                      Confirm replacing current draft text with freshly calculated figures?
                    </span>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn--primary btn--compact"
                        data-confirm-regenerate-draft
                        onClick={() => {
                          onRegenerateDraft();
                          setConfirmRegenOpen(false);
                        }}
                      >
                        Confirm regenerate
                      </button>
                      <button
                        type="button"
                        className="btn btn--compact"
                        data-cancel-regenerate-draft
                        onClick={() => setConfirmRegenOpen(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {amountMismatchWarning && (
              <div
                className="panel panel--amber"
                role="alert"
                data-draft-amount-mismatch
                style={{ padding: 10 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={14} color="#FFB020" aria-hidden="true" />
                  <span style={{ fontSize: 12.5, color: 'var(--dd-amber-soft)' }}>
                    {amountMismatchWarning}
                  </span>
                </div>
              </div>
            )}

            <label htmlFor="reminder-draft-textarea" className="field-label">
              Editable Reminder Message (editing after approval reverts status to Draft)
            </label>
            <textarea
              id="reminder-draft-textarea"
              className="field-textarea"
              placeholder="Choose an amount option above to generate the neutral follow-up template, or compose manually..."
              value={caseRecord.reminderDraft}
              onChange={(e) => onUpdateDraft(e.target.value)}
            />

            {!selectedOption && (
              <span className="field-hint" data-approve-lock-hint>
                Select an amount option above to enable Approve draft.
              </span>
            )}

            <div className="btn-group">
              <button
                type="button"
                className={`btn btn--amber${approvePulse ? ' btn--approve-pulse' : ''}`}
                data-approve-draft
                disabled={!canApprove}
                onClick={handleApproveClick}
              >
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>
                  {caseRecord.draftApproved ? 'Approved by you (not sent)' : 'Approve draft'}
                </span>
              </button>

              <button
                type="button"
                className="btn btn--compact"
                data-copy-draft
                disabled={!caseRecord.reminderDraft?.trim()}
                onClick={handleCopyDraft}
              >
                <Copy size={13} aria-hidden="true" />
                <span>{copiedNotice ? 'Copied!' : 'Copy text'}</span>
              </button>

              <button
                type="button"
                className="btn btn--compact"
                data-download-draft-txt
                disabled={!caseRecord.reminderDraft?.trim()}
                onClick={handleDownloadDraftTxt}
              >
                <Download size={13} aria-hidden="true" />
                <span>Download .txt</span>
              </button>
            </div>
          </section>

        <section
          className="panel no-print"
          aria-label="Payment, follow-up, status, and timeline tracking"
          data-tracking-accordion
        >
          <button
            type="button"
            className="tracking-accordion__trigger"
            data-tracking-toggle
            aria-expanded={trackingOpen}
            aria-controls="review-tracking-body"
            onClick={() => setTrackingOpen((v) => !v)}
          >
            <span className="tracking-accordion__label">
              {trackingOpen ? (
                <ChevronDown size={16} aria-hidden="true" />
              ) : (
                <ChevronRight size={16} aria-hidden="true" />
              )}
              <span>Tracking</span>
              {hasOverdueFollowUp && (
                <span className="status-chip status-chip--review">
                  Overdue follow-up
                </span>
              )}
            </span>
            <span className="field-hint mono">
              {(caseRecord.payments || []).length} payment(s) ·{' '}
              {(caseRecord.followUps || []).length} follow-up(s) ·{' '}
              {(caseRecord.timeline || []).length} events
            </span>
          </button>

          {trackingOpen && (
            <div id="review-tracking-body" data-tracking-body>
              <TimelineRemindersPanel
                caseRecord={caseRecord}
                onRecordPayment={onRecordPayment}
                onRecordFollowUp={onRecordFollowUp}
                onUpdateFollowUpAndStatus={onUpdateFollowUpAndStatus}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
