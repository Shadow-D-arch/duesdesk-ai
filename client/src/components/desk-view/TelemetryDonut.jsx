export function TelemetryDonut({ verifiedDocs = 0, totalDocs = 0, verifiedPct }) {
  const safeTotal = Math.max(totalDocs, 1);
  const ratio = totalDocs > 0 ? Math.min(verifiedDocs / safeTotal, 1) : 0;
  const pct =
    typeof verifiedPct === 'number'
      ? verifiedPct
      : totalDocs > 0
        ? Math.round((verifiedDocs / totalDocs) * 100)
        : 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dash = Math.round(ratio * circumference);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <svg
        width="72"
        height="72"
        viewBox="0 0 72 72"
        role="img"
        aria-label={`Documents verified ${verifiedDocs} of ${totalDocs} (${pct}%)`}
      >
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke="rgba(233, 236, 239, 0.14)"
          strokeWidth="7"
        />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke="#19E68C"
          strokeWidth="7"
          strokeDasharray={`${dash} ${circumference}`}
          strokeLinecap="round"
          transform="rotate(-90 36 36)"
        />
        <text
          x="36"
          y="40"
          textAnchor="middle"
          fill="#F3F6F8"
          fontSize="13"
          fontWeight="600"
          className="mono"
        >
          {verifiedDocs}/{totalDocs}
        </text>
      </svg>

      <div style={{ display: 'grid', gap: 3 }}>
        <div className="mono" style={{ fontSize: 16, fontWeight: 600 }} data-donut-pct>
          {pct}% verified
        </div>
        <div
          style={{ fontSize: 12, color: 'var(--dd-ink-secondary)' }}
          data-donut-caption
        >
          {verifiedDocs} of {totalDocs} staged artifacts verified
        </div>
      </div>
    </div>
  );
}
