import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';

const DEFAULT_DISCLAIMER_STORAGE_KEY = 'duesdesk.disclaimer.dismissed';

export function PolicyDisclaimer({
  compact = false,
  dismissible = false,
  storageKey = DEFAULT_DISCLAIMER_STORAGE_KEY,
}) {
  const [dismissed, setDismissed] = useState(() => {
    if (!dismissible) return false;
    try {
      return window?.sessionStorage?.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  function handleDismiss() {
    setDismissed(true);
    try {
      window?.sessionStorage?.setItem(storageKey, '1');
    } catch {
      // Ignore restricted sessionStorage errors
    }
  }

  return (
    <div
      className={`policy-banner${dismissible ? ' policy-banner--slim' : ''}`}
      role="note"
      data-policy-disclaimer
    >
      <div className="policy-banner__row">
        <span className="policy-banner__content">
          <ShieldCheck size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>
            <strong>Deterministic &amp; Human-Gated:</strong> AI extracts and explains, deterministic code computes balances in integer paise, and you approve every consequential action.
            {!compact &&
              ' Calculated balances are for operational tracking only, not legal advice or automatic dispatches.'}
          </span>
        </span>
        {dismissible && (
          <button
            type="button"
            className="policy-banner__dismiss"
            data-dismiss-disclaimer
            aria-label="Dismiss policy notice"
            onClick={handleDismiss}
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
