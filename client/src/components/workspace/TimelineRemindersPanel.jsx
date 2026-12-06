import { useEffect, useState } from 'react';
import { formatINR } from '@shared/constants/money.js';
import {
  addDaysISO,
  MAX_DATE_ISO,
  MAX_FOLLOWUP_DAYS_AHEAD,
  MAX_FREE_TEXT_LENGTH,
  MIN_DATE_ISO,
  validateCalendarDate,
  validateFreeText,
} from '@shared/schemas/inputValidation.js';
import {
  collectPaymentReferenceMatches,
  defaultNextFollowUpDate,
  deriveSuggestedStatus,
  FOLLOW_UP_CHANNELS,
  getLegalNextStatuses,
  inferPaymentOrigin,
  validateFollowUpInput,
  validatePaymentInput,
} from '../../utils/caseTracking.js';
import { formatTimestampLocal, todayLocalISO } from '../../utils/localDate.js';

export function TimelineRemindersPanel({
  caseRecord,
  onRecordPayment,
  onRecordFollowUp,
  onUpdateFollowUpAndStatus,
}) {
  const localToday = todayLocalISO();
  const maxNextFollowUp = addDaysISO(localToday, MAX_FOLLOWUP_DAYS_AHEAD) || MAX_DATE_ISO;
  const followUpFloorDate =
    validateCalendarDate(caseRecord?.invoiceDate, { required: false }).value ||
    validateCalendarDate(caseRecord?.createdAt, { required: false }).value ||
    MIN_DATE_ISO;

  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(localToday);
  const [payChannel, setPayChannel] = useState('NEFT');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [confirmEarlyDate, setConfirmEarlyDate] = useState(false);

  const [statusVal, setStatusVal] = useState(caseRecord.status);
  const [statusNote, setStatusNote] = useState('');
  const [statusError, setStatusError] = useState('');
  const [intervalDaysVal, setIntervalDaysVal] = useState(
    String(caseRecord.reminderIntervalDays || 7)
  );

  const [fuDate, setFuDate] = useState(localToday);
  const [fuChannel, setFuChannel] = useState('email');
  const [fuOutcome, setFuOutcome] = useState('');
  const [fuNote, setFuNote] = useState('');
  const [fuNextDate, setFuNextDate] = useState(
    defaultNextFollowUpDate(caseRecord, localToday)
  );
  const [nextFollowUpDate, setNextFollowUpDate] = useState(
    caseRecord.nextFollowUpDate || defaultNextFollowUpDate(caseRecord, localToday)
  );
  const [fuError, setFuError] = useState('');

  useEffect(() => {
    setStatusVal(caseRecord.status);
  }, [caseRecord.status]);

  useEffect(() => {
    const fallbackNext = defaultNextFollowUpDate(caseRecord, todayLocalISO());
    setFuNextDate(fallbackNext);
    setNextFollowUpDate(caseRecord.nextFollowUpDate || fallbackNext);
    setIntervalDaysVal(String(caseRecord.reminderIntervalDays || 7));
  }, [caseRecord.id, caseRecord.nextFollowUpDate, caseRecord.reminderIntervalDays]);

  const liveDupMatches = collectPaymentReferenceMatches(caseRecord, payRef);
  const liveDuplicateWarning =
    liveDupMatches.length > 0
      ? `Duplicate reference warning: "${payRef.trim()}" already exists (${liveDupMatches.map((m) => m.label).join('; ')}). Confirm if intentional.`
      : null;

  const livePaymentCheck = validatePaymentInput(
    {
      reference: payRef,
      amount: payAmount,
      date: payDate,
      channel: payChannel,
      note: payNote,
    },
    caseRecord,
    todayLocalISO()
  );

  const suggestedStatus = deriveSuggestedStatus(caseRecord, localToday);
  const legalStatuses = getLegalNextStatuses(caseRecord.status);

  const enrichedPayments = (caseRecord.payments || []).map((p) => ({
    ...p,
    ...inferPaymentOrigin(p, caseRecord),
  }));

  const sortedTimeline = [...(caseRecord.timeline || [])].sort(
    (a, b) => Date.parse(b.timestamp || '') - Date.parse(a.timestamp || '')
  );

  function handlePaymentSubmit(e) {
    e.preventDefault();
    const result = validatePaymentInput(
      {
        reference: payRef,
        amount: payAmount,
        date: payDate,
        channel: payChannel,
        note: payNote,
      },
      caseRecord,
      todayLocalISO()
    );

    if (!result.valid) {
      setPayError(result.error);
      return;
    }

    if (result.duplicateWarning && !confirmDuplicate) {
      setPayError(
        `${result.duplicateWarning} Tick "This is a different payment" below to proceed.`
      );
      return;
    }

    if (result.earlyDateWarning && !confirmEarlyDate) {
      setPayError(
        `${result.earlyDateWarning} Tick confirmation below to proceed.`
      );
      return;
    }

    setPayError('');
    setConfirmDuplicate(false);
    setConfirmEarlyDate(false);
    onRecordPayment(result.payment);
    setPayRef('');
    setPayAmount('');
    setPayNote('');
  }

  function handleFollowUpSubmit(e) {
    e.preventDefault();
    const check = validateFollowUpInput(
      {
        date: fuDate,
        channel: fuChannel,
        outcome: fuOutcome,
        note: fuNote,
        nextFollowUpDate:
          fuNextDate || defaultNextFollowUpDate(caseRecord, todayLocalISO()),
      },
      caseRecord,
      todayLocalISO()
    );
    if (!check.valid) {
      setFuError(check.error);
      return;
    }
    setFuError('');
    onRecordFollowUp(check.followUp);
    setNextFollowUpDate(check.followUp.nextFollowUpDate);
    setFuOutcome('');
    setFuNote('');
  }

  function handleApplySuggested() {
    setStatusError('');
    const parsedInterval = Number.parseInt(intervalDaysVal, 10);
    const nextInterval =
      Number.isFinite(parsedInterval) && parsedInterval >= 1 && parsedInterval <= 90
        ? parsedInterval
        : caseRecord.reminderIntervalDays || 7;
    onUpdateFollowUpAndStatus({
      status: suggestedStatus,
      nextFollowUpDate: nextFollowUpDate || null,
      reminderIntervalDays: nextInterval,
      note: `Applied suggested status (${suggestedStatus})`,
      isSuggested: true,
    });
  }

  function handleManualStatusSubmit(e) {
    e.preventDefault();
    const parsedInterval = Number.parseInt(intervalDaysVal, 10);
    if (!Number.isFinite(parsedInterval) || parsedInterval < 1 || parsedInterval > 90) {
      setStatusError('Reminder interval must be an integer between 1 and 90 days.');
      return;
    }
    if (nextFollowUpDate) {
      const nextCheck = validateCalendarDate(nextFollowUpDate, {
        required: true,
        minDate: MIN_DATE_ISO,
        maxDate: maxNextFollowUp,
        label: 'Next follow-up date',
      });
      if (!nextCheck.valid) {
        setStatusError(nextCheck.error);
        return;
      }
    }
    const noteCheck = validateFreeText(statusNote, {
      required: statusVal !== caseRecord.status,
      maxLength: MAX_FREE_TEXT_LENGTH,
      label: 'Transition note',
    });
    if (!noteCheck.valid) {
      setStatusError(noteCheck.error);
      return;
    }
    setStatusError('');
    onUpdateFollowUpAndStatus({
      status: statusVal,
      nextFollowUpDate: nextFollowUpDate || null,
      reminderIntervalDays: parsedInterval,
      note: noteCheck.value,
      isSuggested: false,
    });
    setStatusNote('');
  }

  return (
    <div style={{ display: 'grid', gap: 14 }} className="no-print">
      <section className="panel" aria-labelledby="record-payment-heading">
        <div className="panel__head">
          <div>
            <h3 className="panel__title" id="record-payment-heading">
              Record Payment &amp; Recalculate
            </h3>
            <p className="panel__sub">
              Integer-paise validation · rejects future dates · checks duplicate refs (including document-verified) &amp; overpayments.
            </p>
          </div>
        </div>

        <form onSubmit={handlePaymentSubmit} style={{ display: 'grid', gap: 10 }}>
          <div className="payment-form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="pay-ref">
                Reference / UTR
              </label>
              <input
                id="pay-ref"
                type="text"
                maxLength={40}
                className="field-input mono"
                placeholder="UTR-910200"
                value={payRef}
                onChange={(e) => {
                  setPayRef(e.target.value);
                  setConfirmDuplicate(false);
                  setPayError('');
                }}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="pay-amount">
                Amount (₹ INR)
              </label>
              <input
                id="pay-amount"
                type="text"
                maxLength={28}
                className="field-input mono"
                placeholder="50000"
                value={payAmount}
                onChange={(e) => {
                  setPayAmount(e.target.value);
                  setPayError('');
                }}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="pay-date">
                Payment Date (Local)
              </label>
              <input
                id="pay-date"
                type="date"
                min={MIN_DATE_ISO}
                max={localToday}
                className="field-input mono"
                value={payDate}
                onChange={(e) => {
                  setPayDate(e.target.value);
                  setConfirmEarlyDate(false);
                  setPayError('');
                }}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="pay-channel">
                Channel
              </label>
              <select
                id="pay-channel"
                className="field-select"
                value={payChannel}
                onChange={(e) => setPayChannel(e.target.value)}
              >
                <option value="NEFT">NEFT</option>
                <option value="RTGS">RTGS</option>
                <option value="IMPS">IMPS</option>
                <option value="UPI">UPI</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="pay-note">
              Payment Note (optional)
            </label>
            <input
              id="pay-note"
              type="text"
              maxLength={MAX_FREE_TEXT_LENGTH}
              className="field-input"
              placeholder="e.g. Second NEFT tranche confirmed by accounts (max 500 chars)"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
            />
          </div>

          {liveDuplicateWarning && (
            <div className="panel panel--amber" role="alert" data-duplicate-warning style={{ padding: 10, gap: 6 }}>
              <span className="field-hint" style={{ color: 'var(--dd-amber-soft)' }}>
                {liveDuplicateWarning}
              </span>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  data-confirm-different-payment
                  checked={confirmDuplicate}
                  onChange={(e) => setConfirmDuplicate(e.target.checked)}
                />
                <span>This is a different payment</span>
              </label>
            </div>
          )}

          {livePaymentCheck.earlyDateWarning && (
            <div className="panel panel--amber" role="alert" data-early-payment-warning style={{ padding: 10, gap: 6 }}>
              <span className="field-hint" style={{ color: 'var(--dd-amber-soft)' }}>
                {livePaymentCheck.earlyDateWarning}
              </span>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  data-confirm-early-payment
                  checked={confirmEarlyDate}
                  onChange={(e) => setConfirmEarlyDate(e.target.checked)}
                />
                <span>Confirm payment date before invoice date</span>
              </label>
            </div>
          )}

          {livePaymentCheck.overpaymentWarning && (
            <div className="overpayment-banner" role="alert">
              {livePaymentCheck.overpaymentWarning}
            </div>
          )}

          {payError && <span className="field-error" role="alert">{payError}</span>}

          <button
            type="submit"
            className="btn btn--primary btn--compact"
            data-submit-payment
            style={{ justifySelf: 'start' }}
          >
            Record Payment Credit
          </button>
        </form>

        {enrichedPayments.length > 0 && (
          <div style={{ display: 'grid', gap: 6 }}>
            <span className="field-label">Payments Recorded ({enrichedPayments.length})</span>
            <div className="table-wrap">
              <table className="data-table" style={{ fontSize: 12 }}>
                <thead>
                  <tr>
                    <th scope="col">Date &amp; Ref</th>
                    <th scope="col">Origin</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Source / Note</th>
                  </tr>
                </thead>
                <tbody>
                  {enrichedPayments.map((p) => (
                    <tr key={p.id}>
                      <td data-label="Date & Ref" className="mono">
                        <div>{p.date}</div>
                        <strong>{p.reference}</strong> ({p.channel})
                      </td>
                      <td data-label="Origin">
                        <span
                          className={`status-chip ${
                            p.origin === 'document-verified'
                              ? 'status-chip--paid'
                              : 'status-chip--uploaded'
                          }`}
                        >
                          {p.origin}
                        </span>
                      </td>
                      <td data-label="Amount" className="mono">
                        <strong>{formatINR(p.amountPaise)}</strong>
                      </td>
                      <td data-label="Source / Note">
                        <div className="field-hint">{p.sourceDoc}</div>
                        {p.note && <div className="field-hint">{p.note}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="schedule-status-heading">
        <div className="panel__head">
          <div>
            <h3 className="panel__title" id="schedule-status-heading">
              Status Transition &amp; Suggested State
            </h3>
            <p className="panel__sub">
              Status never changes silently; apply the deterministic suggestion or submit a legal transition with note.
            </p>
          </div>
        </div>

        <div
          className="case-mini-stat"
          style={{
            alignItems: 'center',
            borderColor:
              suggestedStatus !== caseRecord.status
                ? 'var(--dd-amber-border)'
                : 'var(--dd-emerald-border)',
          }}
          data-suggested-status-box
        >
          <span>
            <strong data-suggested-status-text>Suggested status: {suggestedStatus}</strong>
            <div className="field-hint">
              Current status: {caseRecord.status}
            </div>
          </span>
          <button
            type="button"
            className="btn btn--amber btn--compact"
            data-apply-suggested-status
            disabled={suggestedStatus === caseRecord.status}
            onClick={handleApplySuggested}
          >
            Apply
          </button>
        </div>

        <form onSubmit={handleManualStatusSubmit} style={{ display: 'grid', gap: 10 }}>
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="case-status-select">
                Manual Status Change
              </label>
              <select
                id="case-status-select"
                className="field-select"
                value={statusVal}
                onChange={(e) => {
                  setStatusVal(e.target.value);
                  setStatusError('');
                }}
              >
                {legalStatuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="next-followup-date">
                Next Follow-up Date
              </label>
              <input
                id="next-followup-date"
                type="date"
                min={MIN_DATE_ISO}
                max={maxNextFollowUp}
                className="field-input mono"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="case-reminder-interval">
                Reminder Interval (Days)
              </label>
              <input
                id="case-reminder-interval"
                data-reminder-interval-input
                type="number"
                min="1"
                max="90"
                className="field-input mono"
                value={intervalDaysVal}
                onChange={(e) => {
                  setIntervalDaysVal(e.target.value);
                  setStatusError('');
                }}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="status-change-note">
              Transition Note
            </label>
            <input
              id="status-change-note"
              type="text"
              maxLength={MAX_FREE_TEXT_LENGTH}
              className="field-input"
              placeholder="Reason for manual status change or schedule update (max 500 chars)..."
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
            />
          </div>

          {statusError && <span className="field-error" role="alert">{statusError}</span>}

          <button type="submit" className="btn btn--compact" style={{ justifySelf: 'start' }}>
            Save Status &amp; Schedule
          </button>
        </form>
      </section>

      <section className="panel" aria-labelledby="followup-log-heading">
        <div className="panel__head">
          <div>
            <h3 className="panel__title" id="followup-log-heading">
              Follow-Up Log &amp; Next Reminder
            </h3>
            <p className="panel__sub">
              Default next follow-up sets to today + {caseRecord.reminderIntervalDays || 7} day(s) in local time.
            </p>
          </div>
        </div>

        <form onSubmit={handleFollowUpSubmit} style={{ display: 'grid', gap: 10 }}>
          <div className="payment-form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="fu-date">
                Follow-Up Date (Local)
              </label>
              <input
                id="fu-date"
                type="date"
                min={followUpFloorDate}
                max={localToday}
                className="field-input mono"
                value={fuDate}
                onChange={(e) => setFuDate(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="fu-channel">
                Channel
              </label>
              <select
                id="fu-channel"
                className="field-select"
                value={fuChannel}
                onChange={(e) => setFuChannel(e.target.value)}
              >
                {FOLLOW_UP_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="payment-form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="fu-outcome">
                Outcome
              </label>
              <input
                id="fu-outcome"
                type="text"
                maxLength={MAX_FREE_TEXT_LENGTH}
                className="field-input"
                placeholder="e.g. Accounts promised balance clearance next week (max 500 chars)"
                value={fuOutcome}
                onChange={(e) => setFuOutcome(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="fu-next-date">
                Next Follow-up Date (Default +{caseRecord.reminderIntervalDays || 7}d)
              </label>
              <input
                id="fu-next-date"
                type="date"
                min={fuDate && fuDate > localToday ? fuDate : localToday}
                max={maxNextFollowUp}
                className="field-input mono"
                value={fuNextDate}
                onChange={(e) => setFuNextDate(e.target.value)}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="fu-note">
              Notes
            </label>
            <input
              id="fu-note"
              type="text"
              maxLength={MAX_FREE_TEXT_LENGTH}
              className="field-input"
              placeholder="Contact person or action detail (max 500 chars)..."
              value={fuNote}
              onChange={(e) => setFuNote(e.target.value)}
            />
          </div>

          {fuError && <span className="field-error" role="alert">{fuError}</span>}

          <button
            type="submit"
            className="btn btn--compact"
            data-log-followup
            style={{ justifySelf: 'start' }}
          >
            Log Follow-Up
          </button>
        </form>

        {(caseRecord.followUps || []).length > 0 && (
          <div style={{ display: 'grid', gap: 6 }}>
            <span className="field-label">Logged Follow-Ups ({caseRecord.followUps.length})</span>
            {caseRecord.followUps.map((f) => (
              <div key={f.id} className="timeline-item" data-followup-entry={f.id}>
                <span className="field-hint mono">
                  {f.date} · {f.channel} · Outcome: {f.outcome}
                </span>
                {f.note && <span style={{ fontSize: 12.5 }}>{f.note}</span>}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="activity-history-heading">
        <h3 className="panel__title" id="activity-history-heading">
          Activity Timeline ({sortedTimeline.length})
        </h3>
        <ul className="timeline-list">
          {sortedTimeline.map((evt) => (
            <li key={evt.id} className="timeline-item">
              <span className="field-hint mono">{formatTimestampLocal(evt.timestamp)}</span>
              <span style={{ fontSize: 12.5 }}>{evt.description}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
