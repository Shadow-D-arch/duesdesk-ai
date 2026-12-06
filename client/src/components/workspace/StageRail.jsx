import { Check, Lock } from 'lucide-react';

export function StageRail({ stages = [], onSelectStage }) {
  return (
    <nav className="stage-rail" aria-label="Case verification stages">
      {stages.map((stage, index) => {
        const isActive = stage.active;
        const isLocked = !stage.unlocked;
        const isCompleted = stage.completed && !isActive;
        const prevStage = index > 0 ? stages[index - 1] : null;
        const prevStepLabel = prevStage
          ? prevStage.label.charAt(0) + prevStage.label.slice(1).toLowerCase()
          : 'previous step';

        return (
          <button
            key={stage.id}
            type="button"
            data-stage-step={stage.id}
            data-stage-locked={isLocked ? 'true' : 'false'}
            data-stage-completed={stage.completed ? 'true' : 'false'}
            className={`stage-step${isActive ? ' stage-step--active' : ''}${isCompleted ? ' stage-step--completed' : ''}${isLocked ? ' stage-step--locked' : ''}`}
            aria-current={isActive ? 'step' : undefined}
            aria-disabled={isLocked ? 'true' : undefined}
            disabled={isLocked}
            title={
              isLocked
                ? `Finish ${prevStepLabel} first`
                : stage.title
            }
            onClick={() => {
              if (!isLocked) onSelectStage(stage.id);
            }}
          >
            <span className="stage-step__num" aria-hidden="true">
              {isCompleted ? (
                <Check size={12} strokeWidth={2.5} />
              ) : isLocked ? (
                <Lock size={11} />
              ) : (
                index + 1
              )}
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
