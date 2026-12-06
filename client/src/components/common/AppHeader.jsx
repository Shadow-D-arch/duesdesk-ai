import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../Icons.jsx';
import { BackendHealthDrawer } from './BackendHealthDrawer.jsx';

export function AppHeader({
  health,
  devMode = false,
  isHome = true,
  healthDrawerOpen,
  onToggleHealthDrawer,
}) {
  const isOffline = health.status === 'disconnected';
  const showHealthPill = isOffline || devMode;

  const apiLabel = isOffline
    ? 'Server offline'
    : health.status === 'connected'
      ? 'API Connected'
      : 'API Checking';

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <div className="header-left-group">
          {!isHome && (
            <Link
              to="/"
              className="header-back-btn"
              data-header-back-btn
              aria-label="Back to cases"
              title="Back to cases"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="header-back-btn__text">Back to cases</span>
            </Link>
          )}

          <Link to="/" className="brand-link">
            <span className="brand-mark">
              <BrandMark />
            </span>
            <span>
              <span className="brand-title">DuesDesk AI</span>
              <span className="brand-sub">
                From scattered documents to structured payment recovery
              </span>
            </span>
          </Link>
        </div>

        {showHealthPill && (
          <div className="header-tools">
            <button
              type="button"
              className={`health-pill health-pill--${health.status}`}
              data-header-health-pill
              aria-expanded={healthDrawerOpen}
              aria-controls="backend-health-drawer"
              onClick={onToggleHealthDrawer}
            >
              {isOffline ? (
                <AlertTriangle size={12} aria-hidden="true" />
              ) : (
                <span className="health-pill__dot" aria-hidden="true" />
              )}
              <span>{apiLabel}</span>
            </button>
          </div>
        )}
      </div>

      {healthDrawerOpen && (
        <BackendHealthDrawer health={health} />
      )}
    </header>
  );
}
