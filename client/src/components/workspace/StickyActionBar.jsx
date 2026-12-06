import { ArrowRight } from 'lucide-react';

export function StickyActionBar({ actionState, onTrigger }) {
  if (!actionState) return null;

  return (
    <div
      className="sticky-action-bar no-print"
      role="region"
      aria-label="Primary stage action"
      data-sticky-action-bar
    >
      <span className="sticky-action-bar__hint" data-sticky-action-hint>
        {actionState.helperText}
      </span>
      <button
        type="button"
        className="btn btn--primary"
        data-sticky-primary-cta
        data-sticky-action={actionState.action}
        disabled={Boolean(actionState.disabled)}
        onClick={() => onTrigger?.(actionState)}
      >
        <span>{actionState.primaryLabel}</span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
