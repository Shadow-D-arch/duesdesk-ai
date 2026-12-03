import { AlertCircleIcon, CheckCircleIcon, RefreshIcon } from './Icons.jsx';

function formatCheckTime(date) {
  if (!date) return 'Not checked yet';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function BackendStatusCard({
  status,
  healthData,
  httpStatus,
  errorMessage,
  lastCheckedAt,
  onRetry,
}) {
  const isLoading = status === 'loading';
  const isConnected = status === 'connected';
  const isDisconnected = status === 'disconnected';

  return (
    <aside
      className="status-card"
      aria-labelledby="backend-status-heading"
      aria-live="polite"
    >
      <div className="status-card__top">
        <h2 className="status-card__title" id="backend-status-heading">
          Backend connection
        </h2>

        {isLoading && (
          <span className="status-badge status-badge--loading">
            <RefreshIcon spinning />
            <span>Checking</span>
          </span>
        )}

        {isConnected && (
          <span className="status-badge status-badge--connected">
            <CheckCircleIcon />
            <span>Connected</span>
          </span>
        )}

        {isDisconnected && (
          <span className="status-badge status-badge--disconnected">
            <AlertCircleIcon />
            <span>Disconnected</span>
          </span>
        )}
      </div>

      <p className="status-card__summary">
        {isLoading &&
          'Checking whether the Express API server is reachable through the local Vite proxy.'}
        {isConnected &&
          'The React client and Express backend are communicating normally.'}
        {isDisconnected &&
          'Could not reach the Express API server. Make sure the backend server is running locally.'}
      </p>

      <dl className="status-meta">
        <div className="status-meta__row">
          <dt className="status-meta__label">Endpoint</dt>
          <dd className="status-meta__value mono">GET /api/health</dd>
        </div>

        <div className="status-meta__row">
          <dt className="status-meta__label">Response</dt>
          <dd className="status-meta__value mono">
            {isLoading && 'Pending'}
            {isConnected && `${httpStatus} OK`}
            {isDisconnected && (errorMessage || 'Unavailable')}
          </dd>
        </div>
      </dl>

      {isConnected && healthData && (
        <pre className="status-payload mono" aria-label="Health endpoint JSON payload">
          {JSON.stringify(healthData, null, 2)}
        </pre>
      )}

      {isDisconnected && (
        <div className="status-recovery">
          <div>Start the backend server in a separate PowerShell terminal:</div>
          <code>cd server; npm.cmd run dev</code>
        </div>
      )}

      <div className="status-card__footer">
        <span className="status-card__timestamp">
          Last checked: {formatCheckTime(lastCheckedAt)}
        </span>

        <button
          type="button"
          className="btn btn--secondary btn--compact"
          onClick={onRetry}
          disabled={isLoading}
        >
          <RefreshIcon spinning={isLoading} />
          <span>{isLoading ? 'Checking...' : 'Recheck'}</span>
        </button>
      </div>
    </aside>
  );
}
