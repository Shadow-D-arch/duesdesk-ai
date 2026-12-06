import { AlertTriangle, ArrowLeft, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHelp } from '../../context/HelpContext.jsx';
import { BrandMark } from '../Icons.jsx';
import { BackendHealthDrawer } from './BackendHealthDrawer.jsx';

export function AppHeader({
  health,
  devMode = false,
  isHome = true,
  healthDrawerOpen,
  onToggleHealthDrawer,
}) {
  const { isOpen: helpOpen, openHelp, triggerButtonRef } = useHelp();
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

        <div className="header-tools">
          {showHealthPill && (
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
          )}

          <button
            ref={triggerButtonRef}
            type="button"
            className="help-trigger-btn"
            data-header-help-btn
            aria-expanded={helpOpen}
            aria-haspopup="dialog"
            onClick={() => openHelp()}
          >
            <HelpCircle size={15} aria-hidden="true" />
            <span>Help</span>
          </button>
        </div>
      </div>

      {healthDrawerOpen && (
        <BackendHealthDrawer health={health} />
      )}
    </header>
  );
}
