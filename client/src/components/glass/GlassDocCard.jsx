import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CreditCard,
  FileCheck2,
  FileWarning,
  ReceiptIndianRupee,
  Truck,
} from 'lucide-react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import './glass-card.css';

export const GLASS_CARD_SPRING = {
  type: 'spring',
  duration: 0.5,
  bounce: 0.15,
};

const DOC_TYPE_ICONS = {
  po: FileCheck2,
  invoice: ReceiptIndianRupee,
  challan: Truck,
  payment_proof: CreditCard,
  missing: FileWarning,
};

export function usePrefersReducedMotion() {
  const motionReduced = useReducedMotion();
  const [mqReduced, setMqReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setMqReduced(mq.matches);
    sync();
    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  return Boolean(motionReduced || mqReduced);
}

export function useTabHidden() {
  const [hidden, setHidden] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.hidden) : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const sync = () => setHidden(Boolean(document.hidden));
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  return hidden;
}

function isFineHoverDevice() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

/**
 * Reusable Glass Evidence Card extracted from /lab/glass.
 * Supports deck (/lab/glass 3D fan) and desk (Evidence Desk 4-node grid) variants.
 */
export function GlassDocCard({
  docId,
  docType = 'invoice',
  title,
  values = {},
  status = 'ok', // 'ok' | 'exception' | 'missing'
  selected = false,
  onSelect,
  variant = 'desk', // 'deck' | 'desk'
  isLeftOfSelected = false,
  activateOnHover = false,
  missingFlagged = false,
  slotClassName = '',
  slotRef,
  buttonRef,
  onMovePrev,
  onMoveNext,
  tabHidden = false,
}) {
  const prefersReduced = usePrefersReducedMotion();
  const Icon =
    status === 'missing'
      ? DOC_TYPE_ICONS.missing
      : DOC_TYPE_ICONS[docType] || ReceiptIndianRupee;

  const {
    kicker = '',
    amount = '',
    body = '',
    footerLeft = '',
    footerRight = '',
    statusLabel = '',
  } = values;

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const springRotateX = useSpring(rawRotateX, { stiffness: 180, damping: 18 });
  const springRotateY = useSpring(rawRotateY, { stiffness: 180, damping: 18 });

  const spotRef = useRef(null);
  const rafRef = useRef(0);
  const latestCoordsRef = useRef({ x: 160, y: 120 });
  const [ripples, setRipples] = useState([]);
  const rippleIdRef = useRef(1);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    if (!selected || prefersReduced) {
      rawRotateX.set(0);
      rawRotateY.set(0);
    }
    if (prefersReduced) {
      setRipples([]);
    }
    if (!selected && spotRef.current) {
      spotRef.current.style.opacity = '0';
      spotRef.current.classList.remove('glass-doc-spot--visible');
    }
  }, [selected, prefersReduced, rawRotateX, rawRotateY]);

  const paintSpot = useCallback(() => {
    rafRef.current = 0;
    if (!spotRef.current) return;
    const { x, y } = latestCoordsRef.current;
    spotRef.current.style.transform = `translate3d(${Math.round(x - 180)}px, ${Math.round(y - 180)}px, 0)`;
  }, []);

  const spawnRipplesAt = useCallback(
    (x, y) => {
      if (prefersReduced) return;
      const base = rippleIdRef.current;
      rippleIdRef.current += 3;
      const batch = [0, 120, 240].map((delayMs, i) => ({
        id: base + i,
        x,
        y,
        delayMs,
      }));
      setRipples((prev) => [...prev, ...batch]);
    },
    [prefersReduced]
  );

  function handleRippleEnd(rippleId) {
    setRipples((prev) => prev.filter((r) => r.id !== rippleId));
  }

  function updatePointerLightAndTilt(e, rect) {
    if (!rect.width || !rect.height) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    latestCoordsRef.current = { x, y };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(paintSpot);
    }
    if (spotRef.current && spotRef.current.style.opacity !== '1') {
      spotRef.current.classList.add('glass-doc-spot--visible');
      spotRef.current.style.opacity = '1';
    }
    if (!prefersReduced) {
      const px = Math.min(Math.max(x / rect.width, 0), 1);
      const py = Math.min(Math.max(y / rect.height, 0), 1);
      rawRotateX.set((0.5 - py) * 12);
      rawRotateY.set((px - 0.5) * 12);
    }
  }

  function handlePointerEnter(e) {
    const canHover = e.pointerType === 'mouse' && isFineHoverDevice();
    if (!canHover) return;
    if (activateOnHover && onSelect) {
      onSelect(docId);
    }
    if (activateOnHover || selected) {
      updatePointerLightAndTilt(e, e.currentTarget.getBoundingClientRect());
    }
  }

  function handlePointerMove(e) {
    if (e.pointerType !== 'mouse' || !isFineHoverDevice()) return;
    if (!activateOnHover && !selected) return;
    updatePointerLightAndTilt(e, e.currentTarget.getBoundingClientRect());
  }

  function handlePointerLeave() {
    rawRotateX.set(0);
    rawRotateY.set(0);
    if (spotRef.current) {
      spotRef.current.classList.remove('glass-doc-spot--visible');
      spotRef.current.style.opacity = '0';
    }
  }

  function handlePointerDown(e) {
    if (onSelect) onSelect(docId);
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    spawnRipplesAt(x, y);
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      if (onMovePrev) {
        e.preventDefault();
        onMovePrev();
      }
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      if (onMoveNext) {
        e.preventDefault();
        onMoveNext();
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      if (onSelect) onSelect(docId);
      spawnRipplesAt(rect.width / 2, rect.height / 2);
    }
  }

  const slotAnimate = prefersReduced
    ? {
        opacity: selected ? 1 : variant === 'deck' ? 0.55 : 0.84,
        scale: 1,
        z: 0,
        rotateY: 0,
      }
    : variant === 'deck'
      ? {
          scale: selected ? 1.06 : 0.88,
          z: selected ? 40 : -80,
          rotateY: selected ? 0 : isLeftOfSelected ? 18 : -18,
          opacity: selected ? 1 : 0.55,
        }
      : {
          scale: selected ? 1.03 : 0.96,
          z: selected ? 20 : -24,
          y: selected ? -3 : 0,
          opacity: selected ? 1 : status === 'missing' ? 0.82 : 0.8,
        };

  const slotTransition = prefersReduced
    ? { duration: 0.15, ease: 'easeOut' }
    : GLASS_CARD_SPRING;

  const canIdleFloat = selected && !prefersReduced && !tabHidden;

  const cardClasses = [
    'glass-doc-card',
    `glass-doc-card--${variant}`,
    `glass-doc-card--status-${status}`,
    status !== 'missing' ? 'glass-doc-card--glass-blur' : '',
    missingFlagged ? 'glass-doc-card--missing-flagged' : '',
    selected ? 'glass-doc-card--active' : 'glass-doc-card--inactive',
    tabHidden ? 'glass-doc-paused' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <motion.div
      ref={slotRef}
      className={`glass-doc-slot ${slotClassName}`.trim()}
      style={{ zIndex: selected ? 20 : 5 }}
      initial={false}
      animate={slotAnimate}
      transition={slotTransition}
    >
      <motion.div
        className="glass-doc-float"
        initial={false}
        animate={canIdleFloat ? { y: variant === 'deck' ? [-4, 4, -4] : [-2.5, 2.5, -2.5] } : { y: 0 }}
        transition={
          canIdleFloat
            ? { duration: 6, ease: 'easeInOut', repeat: Infinity }
            : { duration: 0.2 }
        }
      >
        <motion.button
          ref={buttonRef}
          type="button"
          data-glass-card={docId}
          data-desk-doc-id={docId}
          data-desk-doc-type={docType}
          data-glass-status={status}
          className={cardClasses}
          style={prefersReduced ? undefined : { rotateX: springRotateX, rotateY: springRotateY }}
          aria-pressed={selected}
          onFocus={() => {
            if (onSelect) onSelect(docId);
          }}
          onPointerEnter={handlePointerEnter}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onPointerDown={handlePointerDown}
          onKeyDown={handleKeyDown}
        >
          <span className="glass-doc-card__amber-ring" aria-hidden="true" />

          <div className="glass-doc-card__clips" aria-hidden="true">
            <div ref={spotRef} className="glass-doc-spot">
              <span className="glass-doc-spot__core" />
            </div>

            {ripples.map((r) => (
              <span
                key={r.id}
                className="glass-doc-ripple"
                style={{
                  left: `${r.x}px`,
                  top: `${r.y}px`,
                  animationDelay: `${r.delayMs}ms`,
                }}
                onAnimationEnd={() => handleRippleEnd(r.id)}
              />
            ))}
          </div>

          <div className="glass-doc-card__content">
            <div className="glass-doc-card__head">
              <span className="glass-doc-card__icon-box" aria-hidden="true">
                <Icon size={variant === 'deck' ? 22 : 18} />
              </span>
              <div className="glass-doc-card__head-right">
                {kicker && <span className="glass-doc-card__meta-tag">{kicker}</span>}
                {statusLabel && (
                  <span className="glass-doc-card__status-pill">{statusLabel}</span>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gap: 4 }}>
              <h2 className="glass-doc-card__title">{title}</h2>
              {amount && <div className="glass-doc-card__amount">{amount}</div>}
            </div>

            {body && <p className="glass-doc-card__body">{body}</p>}
          </div>

          {(footerLeft || footerRight) && (
            <div className="glass-doc-card__footer">
              <span>{footerLeft}</span>
              <span>{footerRight}</span>
            </div>
          )}
        </motion.button>
      </motion.div>
    </motion.div>
  );
}
