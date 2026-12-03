import { BackendStatusCard } from './BackendStatusCard.jsx';
import { RefreshIcon } from './Icons.jsx';

export function HeroSection({
  status,
  healthData,
  httpStatus,
  errorMessage,
  lastCheckedAt,
  onRetry,
}) {
  const isLoading = status === 'loading';

  return (
    <section className="hero-section" aria-labelledby="hero-heading">
      <div className="container hero-grid">
        <div className="hero-copy">
          <h1 className="hero-title" id="hero-heading">
            Structured payment recovery for Indian small businesses
          </h1>

          <p className="hero-tagline">
            From scattered documents to structured payment recovery.
          </p>

          <p className="hero-description">
            DuesDesk AI helps MSMEs organize invoices, purchase orders, and
            delivery receipts, reconcile payment records for discrepancies or
            missing proof, and prepare evidence-backed recovery reports and
            follow-up tracking.
          </p>

          <div className="hero-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={onRetry}
              disabled={isLoading}
            >
              <RefreshIcon spinning={isLoading} />
              <span>{isLoading ? 'Checking server...' : 'Check server status'}</span>
            </button>

            <a className="btn btn--secondary" href="#workflow">
              Read recovery workflow
            </a>
          </div>
        </div>

        <BackendStatusCard
          status={status}
          healthData={healthData}
          httpStatus={httpStatus}
          errorMessage={errorMessage}
          lastCheckedAt={lastCheckedAt}
          onRetry={onRetry}
        />
      </div>
    </section>
  );
}
