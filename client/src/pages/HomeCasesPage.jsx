import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PolicyDisclaimer } from '../components/common/PolicyDisclaimer.jsx';
import { CaseListTable } from '../components/home/CaseListTable.jsx';
import { PendingActionsPanel } from '../components/home/PendingActionsPanel.jsx';
import { useCaseStore } from '../context/CaseStoreContext.jsx';
import {
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../data/syntheticCases.js';
import { resolveDevMode } from '../utils/devMode.js';
import {
  CASE_FILTER_GROUPS,
  countCasesByGroup,
  filterCasesByGroup,
  resolveDefaultLandingStage,
} from '../utils/workspaceActions.js';

export function HomeCasesPage() {
  const {
    cases,
    loading,
    migrationWarning,
    deleteCase,
    loadSyntheticCase,
    exportCaseJson,
  } = useCaseStore();
  const [filterGroup, setFilterGroup] = useState('All');
  const navigate = useNavigate();
  const location = useLocation();
  const devMode = resolveDevMode(location.search);

  const filteredCases = useMemo(
    () => filterCasesByGroup(cases, filterGroup),
    [cases, filterGroup]
  );

  async function handleLoadSynthetic(key) {
    const id = await loadSyntheticCase(key);
    const fallbackSample =
      key === 'A'
        ? createSyntheticCaseA()
        : key === 'C'
          ? createSyntheticCaseC()
          : createSyntheticCaseB();
    const created = cases.find((c) => c.id === id) || fallbackSample;
    const stage = resolveDefaultLandingStage(created);
    navigate(`/cases/${id}?stage=${stage}`);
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
          <Link to="/cases/new" className="btn btn--primary" data-home-new-case>
            <Plus size={15} aria-hidden="true" />
            <span>New Case</span>
          </Link>
        </div>
      </div>

      {devMode && (
        <div
          className="btn-group"
          data-dev-synthetic-bar
          aria-label="Developer synthetic presets"
        >
          <span className="field-hint mono">dev=1:</span>
          <button
            type="button"
            className="btn btn--compact"
            onClick={() => handleLoadSynthetic('A')}
          >
            Load synthetic case A
          </button>
          <button
            type="button"
            className="btn btn--amber btn--compact"
            onClick={() => handleLoadSynthetic('B')}
          >
            Load synthetic case B
          </button>
          <button
            type="button"
            className="btn btn--compact"
            onClick={() => handleLoadSynthetic('C')}
          >
            Load synthetic case C
          </button>
        </div>
      )}

      <PolicyDisclaimer compact dismissible />

      {migrationWarning && (
        <div className="panel panel--amber" role="alert" style={{ padding: 12 }}>
          <strong>Storage Migration Notice:</strong> {migrationWarning}
        </div>
      )}

      <div className="btn-group" role="group" aria-label="Filter cases by workflow status">
        {CASE_FILTER_GROUPS.map((grp) => {
          const isActive = filterGroup === grp.id;
          const count = countCasesByGroup(cases, grp.id);
          return (
            <button
              key={grp.id}
              type="button"
              data-case-filter={grp.id}
              className={`btn btn--compact${isActive ? ' btn--primary' : ''}`}
              aria-pressed={isActive}
              onClick={() => setFilterGroup(grp.id)}
            >
              <span>
                {grp.label}{' '}
                <span className="mono" style={{ opacity: 0.78 }}>
                  ({count})
                </span>
              </span>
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
              devMode={devMode}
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
