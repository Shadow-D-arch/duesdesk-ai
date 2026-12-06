import { AlertTriangle, ArrowUpRight, CalendarClock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { todayLocalISO } from '../../utils/localDate.js';
import { deriveConcisePendingActions } from '../../utils/workspaceActions.js';

export function PendingActionsPanel({ cases }) {
  const actions = deriveConcisePendingActions(cases, todayLocalISO(), {
    maxItems: 4,
  });

  return (
    <aside className="panel panel--amber" aria-labelledby="pending-actions-heading">
      <div className="panel__head">
        <div>
          <h2 className="panel__title" id="pending-actions-heading">
            Pending Actions
          </h2>
          <p className="panel__sub">
            Top priority next step per active case (up to 4)
          </p>
        </div>
        <span className="status-chip status-chip--review">{actions.length} to do</span>
      </div>

      {actions.length === 0 ? (
        <p className="panel__sub">All active cases are currently resolved or idle.</p>
      ) : (
        <ul className="pending-list">
          {actions.map((act) => (
            <li key={act.id} className="pending-item">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {act.kind === 'followup' ? (
                  <CalendarClock size={14} color="var(--dd-amber)" aria-hidden="true" />
                ) : (
                  <AlertTriangle size={14} color="var(--dd-amber)" aria-hidden="true" />
                )}
                <span className="pending-item__title">{act.title}</span>
              </div>
              <span className="pending-item__meta">{act.meta}</span>
              <Link
                to={`/cases/${act.caseId}${act.targetStage ? `?stage=${act.targetStage}` : ''}`}
                className="btn btn--compact"
                style={{ justifySelf: 'start', marginTop: 4 }}
              >
                <span>Open Case</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
