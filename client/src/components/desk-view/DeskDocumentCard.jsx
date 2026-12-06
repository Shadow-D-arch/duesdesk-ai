import { useRef } from 'react';
import { formatINR } from '@shared/constants/money.js';

export function DeskDocumentCard({
  doc,
  isSelected,
  isException,
  prefersReduced,
  cardRef,
  onSelect,
}) {
  const lightRef = useRef(null);
  const rippleRef = useRef(null);

  function canAnimatePointer() {
    if (prefersReduced) return false;
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }

  function handlePointerMove(e) {
    if (!isSelected || !canAnimatePointer() || !lightRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    lightRef.current.style.transform = `translate3d(${Math.round(x - 80)}px, ${Math.round(y - 80)}px, 0)`;
    lightRef.current.style.opacity = '1';
  }

  function handlePointerLeave() {
    if (!lightRef.current) return;
    lightRef.current.style.opacity = '0';
  }

  function handleClick(e) {
    if (!prefersReduced && rippleRef.current && typeof rippleRef.current.animate === 'function') {
      const rect = e.currentTarget.getBoundingClientRect();
      const cx = rect.width ? e.clientX - rect.left || rect.width / 2 : 80;
      const cy = rect.height ? e.clientY - rect.top || rect.height / 2 : 40;
      rippleRef.current.animate(
        [
          {
            transform: `translate3d(${Math.round(cx - 48)}px, ${Math.round(cy - 48)}px, 0) scale(0.4)`,
            opacity: 0.78,
          },
          {
            transform: `translate3d(${Math.round(cx - 48)}px, ${Math.round(cy - 48)}px, 0) scale(1.65)`,
            opacity: 0,
          },
        ],
        {
          duration: 280,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
        }
      );
    }
    onSelect(doc.id);
  }

  const slotClass =
    doc.type === 'correspondence' ? 'desk-node-slot--correspondence' : '';

  return (
    <div className={slotClass}>
      <button
        ref={cardRef}
        type="button"
        data-desk-doc-id={doc.id}
        data-desk-doc-type={doc.type}
        className={[
          'desk-doc-card',
          isException ? 'desk-doc-card--exception' : '',
          isSelected ? 'desk-doc-card--selected' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-pressed={isSelected}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      >
        <span ref={lightRef} className="doc-pointer-light" aria-hidden="true" />
        <span ref={rippleRef} className="doc-click-ripple" aria-hidden="true" />

        <div className="desk-doc-card__inner">
          <div className="desk-doc-card__top">
            <span className="desk-doc-card__type">{doc.title}</span>
            <span className="desk-doc-card__badge">
              {isException ? 'Exception' : 'Verified'}
            </span>
          </div>
          <div className="desk-doc-card__code">{doc.code}</div>
          <div className="desk-doc-card__amount">
            {doc.extractedAmountPaise !== null
              ? formatINR(doc.extractedAmountPaise)
              : 'Context note'}
          </div>
          <div className="desk-doc-card__meta">
            {doc.issuedDate || 'Date missing'} · {doc.evidenceRef?.document || doc.fileName}
          </div>
        </div>
      </button>
    </div>
  );
}
