import { AlertTriangle } from 'lucide-react';
import { isSafeOfficialGuidanceUrl } from '@shared/schemas/inputValidation.js';
import { getValidationGateState } from '../../utils/extractionStatus.js';
import { buildRecoveryReportModel } from '../../utils/recoveryReport.js';

export function RecoveryReportView({ caseRecord }) {
  const gateState = getValidationGateState(caseRecord);
  const report = buildRecoveryReportModel(caseRecord, gateState);

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {report.isDraftReport && (
        <div
          className="panel panel--amber report-draft-banner"
          role="status"
          data-report-draft-banner
          style={{ padding: '10px 14px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={15} color="#FFB020" aria-hidden="true" />
              <strong>{report.draftBannerText}</strong>
            </div>
            <span className="status-chip status-chip--review" data-report-draft-badge>
              DRAFT
            </span>
          </div>
        </div>
      )}

      <div className="report-sections">
        {report.sections.map((sec, idx) => (
          <article
            key={sec.num}
            className="report-section report-section--stagger"
            style={{ animationDelay: `${Math.min(idx * 55, 500)}ms` }}
            data-report-section={sec.num}
          >
            <h4 className="report-section__title">
              <span className="mono">{sec.num}.</span> {sec.title}
            </h4>

            {sec.paragraphs &&
              sec.paragraphs.map((line, i) => (
                <p key={i} className="report-section__body">
                  {line}
                </p>
              ))}

            {sec.items && (
              <ul style={{ display: 'grid', gap: 4, paddingLeft: 16, listStyle: 'disc' }}>
                {sec.items.map((item, i) => (
                  <li key={i} className="report-section__body">
                    {item}
                  </li>
                ))}
              </ul>
            )}

            {sec.discrepancies && (
              <div style={{ display: 'grid', gap: 8 }}>
                {sec.discrepancies.length === 0 ? (
                  <p className="report-section__body">{sec.emptyText}</p>
                ) : (
                  sec.discrepancies.map((d) => (
                    <div
                      key={d.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: '1px solid var(--dd-border-glass)',
                        background: 'rgba(7, 9, 11, 0.55)',
                        display: 'grid',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 12.5 }}>{d.title}</strong>
                        <span className="mono" style={{ fontSize: 12 }}>
                          Variance: {d.amountText} · Decision: {d.decisionText}
                        </span>
                      </div>
                      <div className="field-hint">Documents: {d.docsInvolved}</div>
                      {d.citations.map((q, qi) => (
                        <code key={qi} className="evidence-quote">
                          {q}
                        </code>
                      ))}
                      <div className="field-hint" style={{ color: 'var(--dd-amber-soft)' }}>
                        {d.policyLine}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {sec.guidanceSlot && (
              <div style={{ display: 'grid', gap: 8 }}>
                <div
                  className="field-hint"
                  data-guidance-registration-note
                  style={{
                    color:
                      sec.guidanceSlot.registrationStatus === 'user_confirms_registered_micro_or_small'
                        ? 'var(--dd-teal)'
                        : 'var(--dd-amber-soft)',
                    fontWeight: 600,
                  }}
                >
                  {sec.guidanceSlot.registrationNotice}
                </div>

                {sec.guidanceSlot.isPlaceholder ? (
                  <p className="report-section__body" data-guidance-placeholder>
                    {sec.guidanceSlot.text}
                  </p>
                ) : (
                  <div data-guidance-retrieved style={{ display: 'grid', gap: 8 }}>
                    {(sec.guidanceSlot.items || []).map((item, gi) => {
                      const chipClass =
                        item.status === 'live'
                          ? 'status-chip--paid'
                          : item.status === 'cached'
                            ? 'status-chip--awaiting'
                            : item.status === 'no_relevant_passage'
                              ? 'status-chip--review'
                              : 'status-chip--followup';
                      return (
                        <div
                          key={item.topicId || gi}
                          data-guidance-report-item={item.topicId || gi}
                          style={{
                            padding: '8px 10px',
                            borderRadius: 6,
                            border: '1px solid var(--dd-teal-border)',
                            background: 'rgba(34, 211, 197, 0.06)',
                            display: 'grid',
                            gap: 4,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <strong style={{ fontSize: 12.5 }}>{item.sourceTitle}</strong>
                            <span className={`status-chip ${chipClass}`}>
                              {item.statusLabel}
                            </span>
                          </div>
                          {item.excerpt ? (
                            <p className="report-section__body" style={{ whiteSpace: 'pre-wrap' }}>
                              {item.excerpt}
                            </p>
                          ) : (
                            <p className="report-section__body">
                              {item.message}
                            </p>
                          )}
                          <div className="field-hint mono" style={{ wordBreak: 'break-all' }}>
                            {isSafeOfficialGuidanceUrl(item.sourceUrl) ? (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: 'var(--dd-teal)' }}
                              >
                                {item.sourceUrl}
                              </a>
                            ) : (
                              <span>Official link blocked by security policy</span>
                            )}{' '}
                            · Retrieved: {item.retrievedAtDisplay} · {item.disclaimer}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {sec.draftPreview && (
              <pre
                style={{
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'var(--dd-font-sans)',
                  fontSize: 12.5,
                  color: 'var(--dd-ink-secondary)',
                  background: 'rgba(7, 9, 11, 0.55)',
                  border: '1px solid var(--dd-border-glass)',
                  borderRadius: 6,
                  padding: '8px 10px',
                }}
              >
                {sec.draftPreview}
              </pre>
            )}
          </article>
        ))}
      </div>

      <footer
        className="report-footer"
        data-report-footer
        style={{
          paddingTop: 10,
          borderTop: '1px solid var(--dd-border-glass)',
          fontSize: 12,
          color: 'var(--dd-ink-muted)',
        }}
      >
        {report.footer}
      </footer>
    </div>
  );
}
