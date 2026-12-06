import { SYNTHETIC_CASE_META, formatINRFromPaise } from '../data/evidenceCaseData.js';
import { BackendStatusCard } from './BackendStatusCard.jsx';
import { BrandMark } from './Icons.jsx';

function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" strokeLinecap="round" />
    </svg>
  );
}

export function Header({
  reconciliation,
  searchQuery,
  onSearchChange,
  healthStatus,
  healthData,
  httpStatus,
  errorMessage,
  lastCheckedAt,
  healthDrawerOpen,
  onToggleHealthDrawer,
  onRetryHealth,
}) {
  const apiLabel =
    healthStatus === 'connected'
      ? 'API Connected'
      : healthStatus === 'loading'
        ? 'API Checking'
        : 'API Disconnected';

  return (
    <header className="desk-header">
      <div className="desk-header__inner">
        <div className="desk-brand">
          <span className="desk-brand__mark">
            <BrandMark />
          </span>
          <div className="desk-brand__text">
            <div className="desk-brand__title-row">
              <span className="desk-brand__name">DuesDesk AI</span>
              <span className="desk-brand__case-tag">{SYNTHETIC_CASE_META.caseId}</span>
            </div>
            <span className="desk-brand__tagline">
              From scattered documents to structured payment recovery · {SYNTHETIC_CASE_META.buyerName}
            </span>
          </div>
        </div>

        <div className="desk-header__meta">
          <div className="header-kpi header-kpi--review">
            <span className="header-kpi__value">1 Discrepancy · Review Needed</span>
          </div>

          <div className="header-kpi">
            <span className="header-kpi__label">Outstanding</span>
            <span className="header-kpi__value">
              {formatINRFromPaise(reconciliation.invoiceOutstandingPaise)}
            </span>
          </div>

          <div className="header-search">
            <label htmlFor="evidence-search" className="skip-link">
              Search evidence documents
            </label>
            <span className="header-search__icon">
              <SearchIcon />
            </span>
            <input
              id="evidence-search"
              type="search"
              className="header-search__input"
              placeholder="Search PO, INV, UTR, LR..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="header-search__clear"
                aria-label="Clear search filter"
                onClick={() => onSearchChange('')}
              >
                ×
              </button>
            )}
          </div>

          <div className="desk-header__controls">
            <button
              type="button"
              className={`health-trigger health-trigger--${healthStatus}`}
              aria-expanded={healthDrawerOpen}
              aria-controls="api-health-drawer"
              onClick={onToggleHealthDrawer}
            >
              <span className="health-trigger__dot" aria-hidden="true" />
              <span>{apiLabel}</span>
            </button>

            <span className="demo-profile-pill">Supplier Demo Profile</span>
          </div>
        </div>
      </div>

      {healthDrawerOpen && (
        <div className="health-drawer-wrap" id="api-health-drawer">
          <div className="health-drawer">
            <BackendStatusCard
              status={healthStatus}
              healthData={healthData}
              httpStatus={httpStatus}
              errorMessage={errorMessage}
              lastCheckedAt={lastCheckedAt}
              onRetry={onRetryHealth}
            />
          </div>
        </div>
      )}
    </header>
  );
}
