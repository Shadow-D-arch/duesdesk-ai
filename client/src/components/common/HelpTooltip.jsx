import { HelpCircle } from 'lucide-react';
import { useHelp } from '../../context/HelpContext.jsx';

export function HelpTooltip({ entryId, label }) {
  const { openHelp } = useHelp();

  return (
    <button
      type="button"
      className="help-badge-btn"
      data-help-badge-btn={entryId}
      aria-label={`Help: ${label}`}
      title={`Open guide: ${label}`}
      onClick={(e) => {
        e.stopPropagation();
        openHelp(entryId);
      }}
    >
      <HelpCircle size={12} aria-hidden="true" />
    </button>
  );
}
