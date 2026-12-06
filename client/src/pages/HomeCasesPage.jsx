import { useMemo, useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CASE_STATUSES } from '@shared/constants/caseStatuses.js';
import { PolicyDisclaimer } from '../components/common/PolicyDisclaimer.jsx';
import { CaseListTable } from '../components/home/CaseListTable.jsx';
import { PendingActionsPanel } from '../components/home/PendingActionsPanel.jsx';
import { useCaseStore } from '../context/CaseStoreContext.jsx';

export function HomeCasesPage() {
  const {
    cases,
    loading,
    migrationWarning,
    deleteCase,
    loadSyntheticCase,
    exportCaseJson,
  } = useCaseStore();
  const [statusFilter, setStatusFilter] = useState('All');
  const navigate = useNavigate();

  const filteredCases = useMemo(() => {
    if (statusFilter === 'All') return cases;
    return cases.filter((c) => c.status === statusFilter);
  }, [cases, statusFilter]);

  async function handleLoadSynthetic(key) {
    const id = await loadSyntheticCase(key);
    navigate(`/cases/${id}`);
  }

  return (
    <main className="page-container" id="main-content">
      <div className="home-hero">
        <div>
          <h1 className="home-hero__title">Payment Recovery Cases</h1>
          <p className="home-hero__sub">
            Organize purchase orders, GST invoices, delivery proofs, and bank credits with integer-paise calculation and human review gates.
          </p>
        </div>

        <div className="btn-group">
          <button
            type="button"
            className="btn btn--compact"
            onClick={() => handleLoadSynthetic('A')}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Load synthetic case A</span>
          </button>
          <button
            type="button"
            className="btn btn--amber btn--compact"
            onClick={() => handleLoadSynthetic('B')}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Load synthetic case B</span>
          </button>
          <button
            type="button"
            className="btn btn--compact"
            onClick={() => handleLoadSynthetic('C')}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Load synthetic case C</span>
          </button>
          <Link to="/cases/new" className="btn btn--primary">
            <Plus size={15} aria-hidden="true" />
            <span>New Case</span>
          </Link>
        </div>
      </div>

      <PolicyDisclaimer />

      {migrationWarning && (
        <div className="panel panel--amber" role="alert" style={{ padding: 12 }}>
          <strong>Storage Migration Notice:</strong> {migrationWarning}
        </div>
      )}

      <div className="btn-group" role="group" aria-label="Filter cases by workflow status">
        {['All', ...CASE_STATUSES].map((st) => {
          const isActive = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              className={`btn btn--compact${isActive ? ' btn--primary' : ''}`}
              aria-pressed={isActive}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </button>
          );
        })}
      </div>

      <div className="home-grid">
        <section aria-label="Case repository list">
          {loading ? (
            <div className="panel">
              <p className="panel__sub">Loading stored cases…</p>
            </div>
          ) : (
            <CaseListTable
              cases={filteredCases}
              onDeleteCase={deleteCase}
              onExportJson={exportCaseJson}
            />
          )}
        </section>

        <PendingActionsPanel cases={cases} />
      </div>
    </main>
  );
}
