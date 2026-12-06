import { useCallback, useEffect, useRef, useState } from 'react';
import {
  markIntroSeenFlag,
  readIntroSeenFlag,
  shouldPlayIntro,
} from '../../utils/introPolicy.js';
import './intro.css';

const FULL_FINISHING_MS = 2450;
const FULL_COMPLETE_MS = 2900;
const REDUCED_FINISHING_MS = 650;
const REDUCED_COMPLETE_MS = 950;
const SKIP_FADE_MS = 200;

const WORDMARK_LETTERS = ['D', 'U', 'E', 'S', 'D', 'E', 'S', 'K'];

const PAPER_CARDS = [
  { id: 'c1', className: 'intro-card--1', label: 'PO', isChallan: false },
  { id: 'c2', className: 'intro-card--2 intro-card--extra', label: null, isChallan: false },
  { id: 'c3', className: 'intro-card--3', label: 'INVOICE', isChallan: false },
  { id: 'c4', className: 'intro-card--4', label: 'CHALLAN', isChallan: true },
  { id: 'c5', className: 'intro-card--5 intro-card--extra', label: null, isChallan: false },
  { id: 'c6', className: 'intro-card--6', label: 'PAYMENT', isChallan: false },
  { id: 'c7', className: 'intro-card--7 intro-card--extra', label: null, isChallan: false },
];

export function IntroSequence({ pathname = '/', search = '' }) {
  // Compute decision ONCE in useState initializer so React StrictMode double-mount cannot flip it.
  const [mode] = useState(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    return shouldPlayIntro({
      pathname,
      search,
      seenFlag: readIntroSeenFlag(),
      reducedMotion,
    });
  });

  const [phase, setPhase] = useState(() => (mode === 'off' ? 'done' : 'active'));
  const timersRef = useRef([]);
  const exitingRef = useRef(false);
  const doneRef = useRef(mode === 'off');
  const scrollRestoreRef = useRef(null);
  const keyListenerRef = useRef(null);

  const restoreScroll = useCallback(() => {
    if (scrollRestoreRef.current) {
      scrollRestoreRef.current();
      scrollRestoreRef.current = null;
    }
  }, []);

  const detachKeyListener = useCallback(() => {
    if (keyListenerRef.current && typeof window !== 'undefined') {
      window.removeEventListener('keydown', keyListenerRef.current, true);
      keyListenerRef.current = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  const triggerSkip = useCallback(() => {
    if (exitingRef.current || doneRef.current) return;
    exitingRef.current = true;
    clearTimers();
    detachKeyListener();
    restoreScroll();
    setPhase('skipping');

    const skipTimer = setTimeout(() => {
      doneRef.current = true;
      setPhase('done');
    }, SKIP_FADE_MS);
    timersRef.current.push(skipTimer);
  }, [clearTimers, detachKeyListener, restoreScroll]);

  useEffect(() => {
    if (mode === 'off' || doneRef.current) {
      return undefined;
    }

    exitingRef.current = false;
    markIntroSeenFlag();

    if (typeof document !== 'undefined' && !scrollRestoreRef.current) {
      const htmlEl = document.documentElement;
      const bodyEl = document.body;
      const prevHtmlOverflow = htmlEl.style.overflow;
      const prevBodyOverflow = bodyEl.style.overflow;
      htmlEl.style.overflow = 'hidden';
      bodyEl.style.overflow = 'hidden';
      scrollRestoreRef.current = () => {
        htmlEl.style.overflow = prevHtmlOverflow;
        bodyEl.style.overflow = prevBodyOverflow;
      };
    }

    const handleCaptureKeyDown = (event) => {
      if (
        event.key === 'Escape' ||
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.code === 'Space'
      ) {
        event.preventDefault();
        event.stopPropagation();
        triggerSkip();
      }
    };

    keyListenerRef.current = handleCaptureKeyDown;
    window.addEventListener('keydown', handleCaptureKeyDown, true);

    const finishStartMs =
      mode === 'reduced' ? REDUCED_FINISHING_MS : FULL_FINISHING_MS;
    const completeMs =
      mode === 'reduced' ? REDUCED_COMPLETE_MS : FULL_COMPLETE_MS;

    const finishTimer = setTimeout(() => {
      if (!exitingRef.current && !doneRef.current) {
        setPhase('finishing');
      }
    }, finishStartMs);

    const completeTimer = setTimeout(() => {
      exitingRef.current = true;
      doneRef.current = true;
      detachKeyListener();
      restoreScroll();
      setPhase('done');
    }, completeMs);

    timersRef.current.push(finishTimer, completeTimer);

    return () => {
      detachKeyListener();
      clearTimers();
      restoreScroll();
    };
  }, [clearTimers, detachKeyListener, mode, restoreScroll, triggerSkip]);

  if (mode === 'off' || phase === 'done') {
    return null;
  }

  const rootClassName = [
    'intro-overlay',
    mode === 'reduced' ? 'intro-overlay--reduced' : 'intro-overlay--full',
    phase === 'finishing' ? 'intro-overlay--finishing' : '',
    phase === 'skipping' ? 'intro-overlay--skipping' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={rootClassName}
      role="presentation"
      aria-hidden="true"
      data-intro-overlay
      data-intro-mode={mode}
      onClick={() => triggerSkip()}
    >
      <button
        type="button"
        className="intro-skip"
        data-intro-skip
        onClick={(e) => {
          e.stopPropagation();
          triggerSkip();
        }}
      >
        Skip
      </button>

      <div className="intro-stage">
        {mode === 'full' && (
          <>
            <svg
              className="intro-ribbon-svg"
              viewBox="0 0 1200 150"
              preserveAspectRatio="none"
            >
              <path
                className="intro-ribbon-path"
                d="M -20 75 C 190 22, 370 128, 600 75 C 830 22, 1010 120, 1220 75"
              />
              <circle className="intro-ribbon-spark" cx="600" cy="75" r="5" />
            </svg>

            <div className="intro-cards-layer">
              {PAPER_CARDS.map((card) => (
                <div key={card.id} className={`intro-card ${card.className}`}>
                  {card.label && (
                    <span className="intro-card__label">{card.label}</span>
                  )}
                  <div className="intro-card__lines">
                    <span className="intro-card__line intro-card__line--full" />
                    <span className="intro-card__line intro-card__line--mid" />
                    <span className="intro-card__line intro-card__line--full" />
                    <span className="intro-card__line intro-card__line--short" />
                  </div>

                  {card.isChallan && (
                    <div className="intro-card__amber-tint">
                      <span className="intro-card__label">CHALLAN</span>
                      <div className="intro-card__lines">
                        <span className="intro-card__line intro-card__line--full" />
                        <span className="intro-card__line intro-card__line--mid" />
                        <span className="intro-card__line intro-card__line--full" />
                        <span className="intro-card__line intro-card__line--short" />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        <div className="intro-brand">
          <div className="intro-wordmark-wrap">
            <div className="intro-wordmark">
              {WORDMARK_LETTERS.map((ch, idx) => (
                <span key={idx} className="intro-letter">
                  {ch}
                </span>
              ))}
            </div>
            {mode === 'full' && <span className="intro-wordmark-sweep" />}
          </div>
          <p className="intro-tagline">AI extracts · Code calculates · You decide</p>
        </div>
      </div>
    </div>
  );
}
