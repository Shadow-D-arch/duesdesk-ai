import { WORKSPACE_STAGES } from '@shared/constants/caseStatuses.js';

export function StageRail({ activeStage, onSelectStage }) {
  return (
    <nav className="stage-rail" aria-label="Case verification stages">
      {WORKSPACE_STAGES.map((stage, index) => {
        const isActive = stage.id === activeStage;
        return (
          <button
            key={stage.id}
            type="button"
            className={`stage-step${isActive ? ' stage-step--active' : ''}`}
            aria-current={isActive ? 'step' : undefined}
            onClick={() => onSelectStage(stage.id)}
          >
            <span className="stage-step__num" aria-hidden="true">
              {index + 1}
            </span>
            <span>
              <span className="stage-step__label">{stage.label}</span>
              <span className="stage-step__title">{stage.title}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
