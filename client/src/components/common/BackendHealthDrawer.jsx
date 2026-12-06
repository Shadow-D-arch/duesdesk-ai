import { BackendStatusCard } from '../BackendStatusCard.jsx';

export function BackendHealthDrawer({ health }) {
  return (
    <div className="health-drawer-shell" id="backend-health-drawer">
      <div className="health-drawer-card">
        <BackendStatusCard
          status={health.status}
          healthData={health.healthData}
          httpStatus={health.httpStatus}
          errorMessage={health.errorMessage}
          lastCheckedAt={health.lastCheckedAt}
          onRetry={health.checkHealth}
        />
      </div>
    </div>
  );
}
