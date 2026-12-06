import { Download, ArrowRight, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatINR } from '@shared/constants/money.js';
import { StatusBadge } from '../common/StatusBadge.jsx';

export function CaseListTable({ cases, onDeleteCase, onExportJson }) {
  if (cases.length === 0) {
    return (
      <div className="panel">
        <p className="panel__sub">
          No cases stored yet. Click New Case or load Synthetic Case A, B, or C above.
        </p>
      </div>
    );
  }

  return (
    <div className="case-list">
      {cases.map((item) => (
        <article key={item.id} className="case-card">
          <div className="case-card__top">
            <div>
              <Link to={`/cases/${item.id}`} className="case-card__title">
                {item.title}
              </Link>
              <div className="case-card__meta">
                <span>Buyer: {item.buyerName}</span>
                <span className="mono">Ref: {item.invoiceRef}</span>
                <span className="mono">
                  Due: {item.dueDate || 'Needs review (missing)'}
                </span>
                {item.syntheticTag && <span>{item.syntheticTag}</span>}
              </div>
            </div>

            <StatusBadge status={item.status} />
          </div>

          <div className="case-card__figures">
            <div className="case-mini-stat">
              <span>Claimed balance</span>
              <strong className="mono">
                {formatINR(item.financials.invoiceBalanceClaimedPaise)}
              </strong>
            </div>
            <div className="case-mini-stat">
              <span>Under review</span>
              <strong className="mono" style={{ color: item.financials.discrepancyUnderReviewPaise > 0 ? 'var(--dd-amber-soft)' : undefined }}>
                {formatINR(item.financials.discrepancyUnderReviewPaise)}
              </strong>
            </div>
            <div className="case-mini-stat">
              <span>Undisputed (info)</span>
              <strong className="mono">
                {item.financials.undisputedDeliveredBalancePaise !== null
                  ? formatINR(item.financials.undisputedDeliveredBalancePaise)
                  : 'Missing proof'}
              </strong>
            </div>
          </div>

          <div className="btn-group">
            <Link to={`/cases/${item.id}`} className="btn btn--primary btn--compact">
              <span>Open Workspace</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <button
              type="button"
              className="btn btn--compact"
              onClick={() => onExportJson(item)}
            >
              <Download size={13} aria-hidden="true" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              className="btn btn--danger btn--compact"
              onClick={() => onDeleteCase(item.id)}
            >
              <Trash2 size={13} aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
