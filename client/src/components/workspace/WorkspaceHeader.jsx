import { ArrowLeft, Download, LayoutList, Monitor } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../common/StatusBadge.jsx';

export function WorkspaceHeader({
  caseRecord,
  devMode = false,
  viewMode,
  onChangeViewMode,
  onExportJson,
}) {
  return (
    <header className="workspace-header">
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/" className="btn btn--compact">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Cases</span>
          </Link>
          <h1 className="workspace-header__title">{caseRecord.title}</h1>
          <StatusBadge status={caseRecord.status} />
        </div>
        <p className="workspace-header__sub">
          Supplier: {caseRecord.supplierName} · Buyer: {caseRecord.buyerName} ·{' '}
          <span className="mono">Invoice: {caseRecord.invoiceRef}</span> ·{' '}
          <span className="mono" data-workspace-due-display>
            Due: {caseRecord.dueDate || 'not established'}
          </span>
        </p>
      </div>

      {devMode && (
        <div className="workspace-header__actions btn-group" data-dev-workspace-tools>
          <div className="view-toggle" role="group" aria-label="Workspace layout view">
            <button
              type="button"
              className={`view-toggle__btn${viewMode === 'desk' ? ' view-toggle__btn--active' : ''}`}
              aria-pressed={viewMode === 'desk'}
              onClick={() => onChangeViewMode('desk')}
            >
              <Monitor size={14} aria-hidden="true" />
              <span>Desk view</span>
            </button>
            <button
              type="button"
              className={`view-toggle__btn${viewMode === 'list' ? ' view-toggle__btn--active' : ''}`}
              aria-pressed={viewMode === 'list'}
              onClick={() => onChangeViewMode('list')}
            >
              <LayoutList size={14} aria-hidden="true" />
              <span>List view</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn--compact"
            onClick={() => onExportJson(caseRecord)}
          >
            <Download size={14} aria-hidden="true" />
            <span>Export JSON</span>
          </button>
        </div>
      )}
    </header>
  );
}
