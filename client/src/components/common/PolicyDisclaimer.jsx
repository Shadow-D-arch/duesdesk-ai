import { ShieldCheck } from 'lucide-react';

export function PolicyDisclaimer({ compact = false }) {
  return (
    <div className="policy-banner" role="note">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <span>
          <strong>Deterministic &amp; Human-Gated:</strong> AI extracts and explains, deterministic code computes balances in integer paise, and you approve every consequential action.{' '}
          {!compact &&
            'Calculated balances are for operational tracking only, not legal advice or automatic dispatches.'}
        </span>
      </div>
    </div>
  );
}
