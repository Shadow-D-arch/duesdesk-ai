import interactionEffectsUrl from '../../assets/svg/evidence-desk/interaction-effects.svg';
import { EVIDENCE_RELATIONSHIPS, formatINRFromPaise } from '../../data/evidenceCaseData.js';

function StatusSymbol({ status }) {
  if (status === 'verified') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.9" />
        <path
          d="M 8.5 12.2 L 10.8 14.5 L 15.5 9.5"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (status === 'review') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M 12 3.5 L 21 19.5 H 3 Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path d="M 12 9.5 V 14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="12" cy="16.8" r="1" fill="currentColor" />
      </svg>
    );
  }

  if (status === 'partial') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.9" />
        <path
          d="M 12 7 V 12 L 15.5 14"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M 4.5 7 L 12 13 L 19.5 7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function EvidenceDocument({
  doc,
  docRef,
  isSelected,
  isDimmed,
  isSearchMatch,
  onSelect,
  onSelectRelationship,
}) {
  const isReview = doc.status === 'review';
  const showRipple = isSelected || isReview;
  const connectedRels = EVIDENCE_RELATIONSHIPS.filter(
    (rel) => rel.fromId === doc.id || rel.toId === doc.id
  );

  function handlePointerMove(event) {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.round(((event.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((event.clientY - rect.top) / rect.height) * 100);
    event.currentTarget.style.setProperty('--spot-x', `${x}%`);
    event.currentTarget.style.setProperty('--spot-y', `${y}%`);
  }

  const patternId = `dd-grain-${doc.id}`;
  const formattedAmount =
    doc.amountPaise !== null ? formatINRFromPaise(doc.amountPaise) : null;

  return (
    <div className={`doc-slot doc-slot--${doc.boardSlot}`}>
      <button
        ref={docRef}
        type="button"
        data-doc-id={doc.id}
        className={[
          'evidence-doc',
          isReview ? 'evidence-doc--review' : '',
          isSelected ? 'evidence-doc--selected' : '',
          isDimmed ? 'evidence-doc--dimmed' : '',
          isSearchMatch ? 'evidence-doc--matched' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={{ '--rest-angle': `${doc.restAngle}deg` }}
        aria-pressed={isSelected}
        aria-label={`${doc.category} ${doc.code}, ${doc.statusLabel}${formattedAmount ? `, ${formattedAmount}` : ''}`}
        onPointerMove={handlePointerMove}
        onClick={() => onSelect(doc.id)}
      >
        <svg className="evidence-doc__grain" aria-hidden="true">
          <defs>
            <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="4" cy="6" r="0.6" fill="#0f1e36" fillOpacity="0.045" />
              <circle cx="16" cy="14" r="0.6" fill="#0f1e36" fillOpacity="0.035" />
              <circle cx="21" cy="4" r="0.5" fill="#0f1e36" fillOpacity="0.04" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>

        <span className="evidence-doc__spotlight" aria-hidden="true" />

        {showRipple && (
          <img
            src={interactionEffectsUrl}
            alt=""
            aria-hidden="true"
            className="evidence-doc__ripple"
          />
        )}

        <div className="evidence-doc__header">
          <span className="evidence-doc__category">{doc.category}</span>
          <span className={`evidence-doc__stamp evidence-doc__stamp--${doc.status}`}>
            <StatusSymbol status={doc.status} />
            <span>{doc.statusLabel}</span>
          </span>
        </div>

        <div className="evidence-doc__code">{doc.code}</div>
        <div className="evidence-doc__issuer">{doc.issuer}</div>

        <div className="evidence-doc__divider" />

        <div className="evidence-doc__footer">
          <span className="evidence-doc__metric">{doc.keyMetricLabel}</span>
          {formattedAmount && (
            <span className="evidence-doc__amount">{formattedAmount}</span>
          )}
        </div>

        <div className="evidence-doc__date">Dated {doc.issuedDate}</div>
      </button>

      {connectedRels.length > 0 && (
        <div className="mobile-doc-links" aria-label={`Linked evidence for ${doc.code}`}>
          {connectedRels.map((rel) => (
            <button
              key={rel.id}
              type="button"
              className={[
                'mobile-doc-link',
                rel.tone === 'review' ? 'mobile-doc-link--discrepancy' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onSelectRelationship(rel.id)}
            >
              {rel.pillText}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
