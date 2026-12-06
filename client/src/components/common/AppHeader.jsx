import { AlertTriangle, FolderKanban, Plus } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { BrandMark } from '../Icons.jsx';
import { BackendHealthDrawer } from './BackendHealthDrawer.jsx';

export function AppHeader({
  health,
  devMode = false,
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
        <NavLink to="/" className="brand-link">
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span>
            <span className="brand-title">DuesDesk AI</span>
            <span className="brand-sub">
              From scattered documents to structured payment recovery
            </span>
          </span>
        </NavLink>

        <nav className="primary-nav" aria-label="Primary navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `nav-link${isActive ? ' nav-link--active' : ''}`
            }
          >
            <FolderKanban size={15} aria-hidden="true" />
            <span>Home / Cases</span>
          </NavLink>
          <NavLink
            to="/cases/new"
            className={({ isActive }) =>
              `nav-link${isActive ? ' nav-link--active' : ''}`
            }
          >
            <Plus size={15} aria-hidden="true" />
            <span>New Case</span>
          </NavLink>
        </nav>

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
