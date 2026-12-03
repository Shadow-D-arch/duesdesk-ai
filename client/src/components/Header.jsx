import { BrandMark } from './Icons.jsx';

const HEADER_STATUS_COPY = {
  loading: {
    pillText: 'Checking API',
    fullLabel: 'API status: Checking backend connection',
    modifier: 'header-status--loading',
  },
  connected: {
    pillText: 'API Connected',
    fullLabel: 'API status: Backend connected',
    modifier: 'header-status--connected',
  },
  disconnected: {
    pillText: 'API Disconnected',
    fullLabel: 'API status: Backend disconnected',
    modifier: 'header-status--disconnected',
  },
};

export function Header({ status }) {
  const statusInfo = HEADER_STATUS_COPY[status] ?? HEADER_STATUS_COPY.loading;

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <a className="brand-lockup" href="#top" aria-label="DuesDesk AI home">
          <BrandMark />
          <span className="brand-lockup__name">DuesDesk AI</span>
        </a>

        <div
          className={`header-status ${statusInfo.modifier}`}
          role="status"
          aria-live="polite"
          aria-label={statusInfo.fullLabel}
        >
          <span className="status-dot" aria-hidden="true" />
          <span className="header-status__label">{statusInfo.pillText}</span>
        </div>
      </div>
    </header>
  );
}
