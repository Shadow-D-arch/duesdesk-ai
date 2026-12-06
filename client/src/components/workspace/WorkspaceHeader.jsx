import { ArrowLeft, Download, LayoutList, Monitor, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../common/StatusBadge.jsx';

export function WorkspaceHeader({
  caseRecord,
  viewMode,
  onChangeViewMode,
  onExportJson,
  onDeleteCase,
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
          <span className="mono">
            Due: {caseRecord.dueDate || 'Needs review (not guessed)'}
          </span>
        </p>
      </div>

      <div className="workspace-header__actions btn-group">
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

        <button
          type="button"
          className="btn btn--danger btn--compact"
          onClick={onDeleteCase}
        >
          <Trash2 size={14} aria-hidden="true" />
          <span>Delete Case</span>
        </button>
      </div>
    </header>
  );
}
