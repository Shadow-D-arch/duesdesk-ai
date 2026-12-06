import { formatINR } from '@shared/constants/money.js';

export function TelemetryBarChart({ financials }) {
  const rows = [
    { label: 'PO', value: financials.poTotalPaise, color: '#38BDF8' },
    { label: 'Invoice', value: financials.invoiceTotalPaise, color: '#22D3C5' },
    { label: 'Challan', value: financials.deliveryTotalPaise, color: '#19E68C' },
    { label: 'Payments', value: financials.totalPaidPaise ?? 0, color: '#94A3B8' },
  ];

  const numericValues = rows
    .map((r) => (typeof r.value === 'number' ? r.value : 0));
  const maxVal = Math.max(...numericValues, 1);

  return (
    <div style={{ display: 'grid', gap: 8 }} aria-label="PO vs Invoice vs Challan vs Payments amounts comparison">
      {rows.map((row) => {
        const isMissing = row.value === null || row.value === undefined;
        const pct = isMissing
          ? 0
          : row.value === 0
            ? 2
            : Math.max(4, Math.round((row.value / maxVal) * 100));

        return (
          <div key={row.label} style={{ display: 'grid', gap: 3 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
              <span style={{ color: 'var(--dd-ink-secondary)' }}>{row.label}</span>
              <span className="mono" style={{ fontVariantNumeric: 'tabular-nums', color: isMissing ? 'var(--dd-ink-muted)' : undefined }}>
                {isMissing ? 'Missing' : formatINR(row.value)}
              </span>
            </div>
            <svg width="100%" height="7" viewBox="0 0 100 7" preserveAspectRatio="none" aria-hidden="true">
              <rect x="0" y="0" width="100" height="7" rx="3.5" fill="rgba(233,236,239,0.1)" />
              {pct > 0 && (
                <rect x="0" y="0" width={pct} height="7" rx="3.5" fill={row.color} />
              )}
            </svg>
          </div>
        );
      })}
    </div>
  );
}
