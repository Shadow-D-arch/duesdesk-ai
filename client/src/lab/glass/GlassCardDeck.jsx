import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  GLASS_CARD_SPRING,
  GlassDocCard,
  usePrefersReducedMotion,
  useTabHidden,
} from '../../components/glass/GlassDocCard.jsx';
import './glass.css';

const GLASS_CARDS = [
  {
    id: 'po',
    docType: 'po',
    kicker: 'PO-2026-409',
    title: 'Purchase Order',
    amount: '₹2,00,000',
    body: 'Purchase Order ₹2,00,000 · Authorized buyer contract baseline for 100 CNC-machined housings.',
    footerLeft: 'Verified baseline',
    footerRight: '100 units',
  },
  {
    id: 'invoice',
    docType: 'invoice',
    kicker: 'INV-2026-0814',
    title: 'Invoice',
    amount: '₹2,00,000',
    body: 'Invoice ₹2,00,000 (₹1,50,000 balance) · ₹50,000 NEFT credit UTR-904821 matched.',
    footerLeft: 'Calculated balance',
    footerRight: '₹1,50,000 due',
  },
  {
    id: 'challan',
    docType: 'challan',
    kicker: 'LR-8821',
    title: 'Delivery Challan',
    amount: '₹1,80,000',
    body: 'Delivery Challan ₹1,80,000 (₹20,000 difference: needs review) · Gate log shows 90 of 100 units.',
    footerLeft: 'Needs review',
    footerRight: '90 / 100 units',
  },
];

export function GlassCardDeck() {
  const prefersReduced = usePrefersReducedMotion();
  const tabHidden = useTabHidden();
  const [activeIndex, setActiveIndex] = useState(1);
  const deckRef = useRef(null);
  const slotRefs = useRef([]);
  const cardRefs = useRef([]);
  const [ambientOffset, setAmbientOffset] = useState({ x: 0, y: 0 });

  const syncAmbientPosition = useCallback(() => {
    const deckEl = deckRef.current;
    const slotEl = slotRefs.current[activeIndex];
    if (!deckEl || !slotEl) return;
    const nextX = Math.round(slotEl.offsetLeft + slotEl.offsetWidth / 2 - deckEl.clientWidth / 2);
    const nextY = Math.round(slotEl.offsetTop + slotEl.offsetHeight / 2 - deckEl.clientHeight / 2);
    setAmbientOffset((prev) =>
      prev.x === nextX && prev.y === nextY ? prev : { x: nextX, y: nextY }
    );
  }, [activeIndex]);

  useLayoutEffect(() => {
    syncAmbientPosition();
  }, [syncAmbientPosition]);

  useEffect(() => {
    window.addEventListener('resize', syncAmbientPosition);
    return () => window.removeEventListener('resize', syncAmbientPosition);
  }, [syncAmbientPosition]);

  function moveFocusAndActivate(nextIdx) {
    const clamped = Math.max(0, Math.min(GLASS_CARDS.length - 1, nextIdx));
    setActiveIndex(clamped);
    cardRefs.current[clamped]?.focus();
  }

  return (
    <main className="glass-lab-root" id="main-content">
      <div className="glass-lab-header">
        <span className="glass-lab-kicker">DuesDesk Motion Lab · /lab/glass</span>
        <h1 className="glass-lab-title">Fluid Evidence Deck</h1>
        <p className="glass-lab-sub">
          Hover or focus any card to promote it; move across the surface for optical light &amp; tilt; click to ripple.
        </p>
      </div>

      <section className="glass-stage" aria-label="Interactive amber glass evidence cards">
        <motion.div
          className="glass-ambient"
          initial={{ opacity: 0, x: 0, y: 0 }}
          animate={{
            opacity: 0.35,
            x: ambientOffset.x,
            y: ambientOffset.y,
          }}
          transition={
            prefersReduced
              ? {
                  opacity: { duration: 0.15, ease: 'easeOut' },
                  x: { duration: 0 },
                  y: { duration: 0 },
                }
              : {
                  opacity: { duration: 0.4, ease: [0.23, 1, 0.32, 1] },
                  x: GLASS_CARD_SPRING,
                  y: GLASS_CARD_SPRING,
                }
          }
          aria-hidden="true"
        />

        <div ref={deckRef} className="glass-deck-row">
          {GLASS_CARDS.map((card, index) => (
            <GlassDocCard
              key={card.id}
              docId={card.id}
              docType={card.docType}
              title={card.title}
              status="ok"
              variant="deck"
              selected={index === activeIndex}
              isLeftOfSelected={index < activeIndex}
              activateOnHover
              tabHidden={tabHidden}
              values={{
                kicker: card.kicker,
                amount: card.amount,
                body: card.body,
                footerLeft: card.footerLeft,
                footerRight: card.footerRight,
              }}
              slotRef={(el) => {
                slotRefs.current[index] = el;
              }}
              buttonRef={(el) => {
                cardRefs.current[index] = el;
              }}
              onSelect={() => setActiveIndex(index)}
              onMovePrev={() => moveFocusAndActivate(index - 1)}
              onMoveNext={() => moveFocusAndActivate(index + 1)}
            />
          ))}
        </div>
      </section>

      <p className="glass-lab-hint">
        Keyboard: Tab to enter deck, ArrowLeft / ArrowRight to focus cards, Enter / Space to trigger center ripple.
      </p>
    </main>
  );
}
