import { useEffect, useRef, useState } from 'react';
import {
  CURSOR_GLOW_CORE_SIZE_PX,
  CURSOR_GLOW_HALO_LERP,
  CURSOR_GLOW_HALO_SIZE_PX,
  CURSOR_GLOW_MAX_RINGS,
  CURSOR_GLOW_RING_COUNT,
  CURSOR_GLOW_RING_STAGGER_MS,
  CURSOR_GLOW_SETTLE_EPSILON,
  isInsideGlassCard,
  isInteractiveCursorTarget,
  isTextInputTarget,
  shouldEnableCursorGlow,
  syncHtmlCursorClass,
} from '../../utils/cursorGlowPolicy.js';
import './cursor-glow.css';

function readMediaMatches(query) {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(query).matches;
}

function subscribeMediaQuery(query, onChange) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(query);
  if (mq.addEventListener) {
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }
  mq.addListener(onChange);
  return () => mq.removeListener(onChange);
}

/**
 * Site-wide decorative emerald ball that tracks fine pointers 1:1 on rAF with a trailing teal halo.
 * Purely visual (pointer-events: none, aria-hidden). Hides over text inputs and turns into a scaled
 * outline ring over interactive controls.
 */
export function CursorGlow({ search = '' }) {
  const [fineHover, setFineHover] = useState(() =>
    readMediaMatches('(hover: hover) and (pointer: fine)')
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    readMediaMatches('(prefers-reduced-motion: reduce)')
  );

  const rootRef = useRef(null);
  const haloRef = useRef(null);
  const coreRef = useRef(null);

  useEffect(() => {
    const syncFineHover = () =>
      setFineHover(readMediaMatches('(hover: hover) and (pointer: fine)'));
    const syncReduced = () =>
      setReducedMotion(readMediaMatches('(prefers-reduced-motion: reduce)'));
    syncFineHover();
    syncReduced();
    const unsubFine = subscribeMediaQuery('(hover: hover) and (pointer: fine)', syncFineHover);
    const unsubReduced = subscribeMediaQuery('(prefers-reduced-motion: reduce)', syncReduced);
    return () => {
      unsubFine();
      unsubReduced();
    };
  }, []);

  const enabled = shouldEnableCursorGlow({ fineHover, reducedMotion, search });

  useEffect(() => {
    if (!enabled) {
      if (typeof document !== 'undefined') {
        syncHtmlCursorClass(document, false);
      }
      return undefined;
    }

    const rootEl = rootRef.current;
    const haloEl = haloRef.current;
    const coreEl = coreRef.current;
    if (!rootEl || !haloEl || !coreEl) return undefined;

    const coreHalf = CURSOR_GLOW_CORE_SIZE_PX / 2;
    const haloHalf = CURSOR_GLOW_HALO_SIZE_PX / 2;

    let rafId = null;
    let hasPointer = false;
    let targetX = 0;
    let targetY = 0;
    let haloX = 0;
    let haloY = 0;

    const setLoopState = (active) => {
      rootEl.dataset.loopActive = active ? 'true' : 'false';
    };

    const writeTransforms = () => {
      coreEl.style.transform = `translate3d(${targetX - coreHalf}px, ${targetY - coreHalf}px, 0)`;
      haloEl.style.transform = `translate3d(${haloX - haloHalf}px, ${haloY - haloHalf}px, 0)`;
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      setLoopState(false);
    };

    const deactivateOrb = () => {
      hasPointer = false;
      rootEl.classList.remove(
        'cursor-glow--visible',
        'cursor-glow--over-input',
        'cursor-glow--interactive'
      );
      syncHtmlCursorClass(document, false);
      stopLoop();
    };

    const tick = () => {
      if (document.hidden || !hasPointer) {
        stopLoop();
        return;
      }

      haloX += (targetX - haloX) * CURSOR_GLOW_HALO_LERP;
      haloY += (targetY - haloY) * CURSOR_GLOW_HALO_LERP;

      const haloSettled =
        Math.abs(targetX - haloX) < CURSOR_GLOW_SETTLE_EPSILON &&
        Math.abs(targetY - haloY) < CURSOR_GLOW_SETTLE_EPSILON;

      if (haloSettled) {
        haloX = targetX;
        haloY = targetY;
        writeTransforms();
        stopLoop();
        return;
      }

      writeTransforms();
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== null || document.hidden || !hasPointer) return;
      setLoopState(true);
      rafId = window.requestAnimationFrame(tick);
    };

    const syncTargetMode = (target) => {
      const overInput = isTextInputTarget(target);
      const interactive = !overInput && isInteractiveCursorTarget(target);
      rootEl.classList.toggle('cursor-glow--over-input', overInput);
      rootEl.classList.toggle('cursor-glow--interactive', interactive);
    };

    const handlePointerMove = (event) => {
      if (event.pointerType === 'touch' || event.pointerType === 'coarse') {
        deactivateOrb();
        return;
      }
      if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') {
        return;
      }

      targetX = event.clientX;
      targetY = event.clientY;
      syncTargetMode(event.target);

      if (!hasPointer) {
        hasPointer = true;
        haloX = targetX;
        haloY = targetY;
        writeTransforms();
        rootEl.classList.add('cursor-glow--visible');
        syncHtmlCursorClass(document, true);
      }

      if (rafId === null) {
        startLoop();
      }
    };

    const clearAllRings = () => {
      const rings = rootEl.querySelectorAll('.cursor-glow__ring');
      rings.forEach((node) => node.remove());
    };

    const handlePointerDown = (event) => {
      if (event.pointerType === 'touch' || event.pointerType === 'coarse') {
        deactivateOrb();
        return;
      }
      if (document.hidden || (event.button !== undefined && event.button !== 0)) return;
      if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') {
        return;
      }
      if (isInsideGlassCard(event.target)) return;

      const x = event.clientX;
      const y = event.clientY;

      for (let i = 0; i < CURSOR_GLOW_RING_COUNT; i += 1) {
        const existingRings = rootEl.querySelectorAll('.cursor-glow__ring');
        if (existingRings.length >= CURSOR_GLOW_MAX_RINGS && existingRings[0]) {
          existingRings[0].remove();
        }

        const ring = document.createElement('span');
        ring.className = 'cursor-glow__ring';
        ring.style.setProperty('--ring-x', `${x}px`);
        ring.style.setProperty('--ring-y', `${y}px`);
        if (i > 0) {
          ring.style.animationDelay = `${i * CURSOR_GLOW_RING_STAGGER_MS}ms`;
        }

        const cleanup = () => ring.remove();
        ring.addEventListener('animationend', cleanup, { once: true });
        ring.addEventListener('animationcancel', cleanup, { once: true });
        rootEl.appendChild(ring);
      }
    };

    const handleMouseOut = (event) => {
      if (!event.relatedTarget) {
        deactivateOrb();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (hasPointer) {
        startLoop();
      }
    };

    setLoopState(false);

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('mouseout', handleMouseOut);
    window.addEventListener('blur', deactivateOrb);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      deactivateOrb();
      clearAllRings();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('mouseout', handleMouseOut);
      window.removeEventListener('blur', deactivateOrb);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div ref={rootRef} className="cursor-glow" aria-hidden="true" data-cursor-glow>
      <div ref={haloRef} className="cursor-glow__halo" />
      <div ref={coreRef} className="cursor-glow__core">
        <div className="cursor-glow__core-dot" />
      </div>
    </div>
  );
}
