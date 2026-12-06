import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

function buildEdgePath(a, b, orientation) {
  if (orientation === 'horizontal') {
    const startX = a.left <= b.left ? a.left + a.width : a.left;
    const endX = a.left <= b.left ? b.left : b.left + b.width;
    const startY = Math.round(a.top + a.height / 2);
    const endY = Math.round(b.top + b.height / 2);
    const midX = Math.round((startX + endX) / 2);
    const midY = Math.round((startY + endY) / 2);
    if (Math.abs(startY - endY) <= 2) {
      return {
        d: `M ${Math.round(startX)} ${startY} L ${Math.round(endX)} ${endY}`,
        midX,
        midY,
      };
    }
    return {
      d: `M ${Math.round(startX)} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${Math.round(endX)} ${endY}`,
      midX,
      midY,
    };
  }

  const startX = Math.round(a.left + a.width / 2);
  const endX = Math.round(b.left + b.width / 2);
  const startY = Math.round(a.top + a.height);
  const endY = Math.round(b.top);
  const midX = Math.round((startX + endX) / 2);
  const midY = Math.round((startY + endY) / 2);
  if (Math.abs(startX - endX) <= 2) {
    return {
      d: `M ${startX} ${startY} L ${endX} ${endY}`,
      midX,
      midY,
    };
  }
  return {
    d: `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`,
    midX,
    midY,
  };
}

function resolveLinkVisual(edgeId, checks, discrepancies, documents, payments) {
  const hasDoc = (type) => (documents || []).some((d) => d.type === type);

  if (edgeId === 'po-inv') {
    if (!hasDoc('po') || !hasDoc('invoice')) {
      return { state: 'missing', tag: null };
    }
    const chk = (checks || []).find((c) => c.id === 'po-vs-invoice');
    const disc = (discrepancies || []).find((d) => d.id === 'disc-po-invoice-mismatch');
    if (disc?.decision === 'confirm') return { state: 'confirmed', tag: 'Confirmed' };
    if (disc?.decision === 'ignore') return { state: 'ignored', tag: 'Ignored' };
    if (chk && chk.status !== 'matched') {
      return { state: 'exception', tag: disc?.decision === 'dispute' ? 'Disputed' : null };
    }
    return { state: 'matched', tag: null };
  }

  if (edgeId === 'inv-challan') {
    if (!hasDoc('invoice') || !hasDoc('challan')) {
      return { state: 'missing', tag: null };
    }
    const chk = (checks || []).find((c) => c.id === 'invoice-vs-challan');
    const disc = (discrepancies || []).find(
      (d) => d.id === 'disc-delivery-shortfall' || d.id === 'disc-delivery-excess'
    );
    if (disc?.decision === 'confirm') return { state: 'confirmed', tag: 'Confirmed' };
    if (disc?.decision === 'ignore') return { state: 'ignored', tag: 'Ignored' };
    if (chk && (chk.status === 'discrepancy' || chk.status === 'mismatch')) {
      return { state: 'exception', tag: disc?.decision === 'dispute' ? 'Disputed' : null };
    }
    return { state: 'matched', tag: null };
  }

  // challan-pay
  if (!hasDoc('challan') || !hasDoc('payment_proof')) {
    return { state: 'missing', tag: null };
  }
  const payChk = (checks || []).find((c) => c.id === 'invoice-vs-payments');
  const overDisc = (discrepancies || []).find((d) => d.id === 'disc-overpayment');
  if (overDisc?.decision === 'confirm') return { state: 'confirmed', tag: 'Confirmed' };
  if (payChk?.status === 'overpaid') return { state: 'exception', tag: null };
  if ((payments || []).length === 0) return { state: 'missing', tag: null };
  return { state: 'matched', tag: null };
}

function easeOutQuintic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function DeskPathwaysSvg({
  stageEl,
  slotRefs,
  documents,
  checks,
  discrepancies,
  payments,
  runSeqNonce,
  prefersReduced,
  isMobile,
  tabHidden,
}) {
  const uid = useId().replace(/:/g, '');
  const [layout, setLayout] = useState({ width: 720, height: 400, edges: [] });
  const [pulsePhase, setPulsePhase] = useState('idle'); // 'idle' | 'running' | 'done'
  const [discrepancyLit, setDiscrepancyLit] = useState(true);
  const pathElsRef = useRef({});
  const pulseGroupRef = useRef(null);
  const pulseDotRef = useRef(null);
  const pulseHaloRef = useRef(null);

  useLayoutEffect(() => {
    if (!stageEl || isMobile) {
      setLayout((prev) => (prev.edges.length === 0 ? prev : { ...prev, edges: [] }));
      return undefined;
    }

    function measure() {
      const stageW = stageEl.offsetWidth || 720;
      const stageH = stageEl.offsetHeight || 400;

      const boxFor = (type) => {
        const cardEl = stageEl.querySelector(`[data-desk-doc-type="${type}"]`);
        const el = cardEl?.closest('.glass-doc-slot') || slotRefs?.current?.[type];
        if (!el) return null;
        let x = 0;
        let y = 0;
        let curr = el;
        while (curr && curr !== stageEl) {
          x += curr.offsetLeft;
          y += curr.offsetTop;
          curr = curr.offsetParent;
        }
        return {
          left: x,
          top: y,
          width: el.offsetWidth || 0,
          height: el.offsetHeight || 0,
        };
      };

      const poBox = boxFor('po');
      const invBox = boxFor('invoice');
      const chBox = boxFor('challan');
      const payBox = boxFor('payment_proof');

      const defs = [
        { id: 'po-inv', a: poBox, b: invBox, orientation: 'horizontal', delayMs: 0 },
        { id: 'inv-challan', a: invBox, b: chBox, orientation: 'vertical', delayMs: 350 },
        { id: 'challan-pay', a: chBox, b: payBox, orientation: 'horizontal', delayMs: 700 },
      ];

      const edges = [];
      for (const item of defs) {
        if (!item.a || !item.b) continue;
        const geom = buildEdgePath(item.a, item.b, item.orientation);
        const visual = resolveLinkVisual(item.id, checks, discrepancies, documents, payments);
        edges.push({
          id: item.id,
          ...geom,
          ...visual,
          delayMs: item.delayMs,
        });
      }

      setLayout({ width: stageW, height: stageH, edges });
    }

    measure();
    const rafId = requestAnimationFrame(measure);
    const timerId = setTimeout(measure, 80);
    const observer = new ResizeObserver(measure);
    observer.observe(stageEl);
    const gridEl = stageEl.querySelector('.desk-nodes-grid');
    if (gridEl) observer.observe(gridEl);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      observer.disconnect();
    };
  }, [stageEl, slotRefs, documents, checks, discrepancies, payments, isMobile]);

  // Traveling emerald/amber pulse dot along links during one-shot Run reconciliation sequence
  useEffect(() => {
    if (!runSeqNonce || prefersReduced || isMobile || layout.edges.length === 0) {
      setPulsePhase(runSeqNonce > 0 ? 'done' : 'idle');
      setDiscrepancyLit(true);
      if (pulseGroupRef.current) pulseGroupRef.current.style.opacity = '0';
      return undefined;
    }

    setPulsePhase('running');
    setDiscrepancyLit(false);
    const stepMs = 350;
    const totalMs = layout.edges.length * stepMs;
    let startTs = null;
    let pausedAt = null;
    let totalPaused = 0;
    let litDiscrepancy = false;
    let rafId = 0;

    function tick(now) {
      if (document.hidden || tabHidden) {
        if (!pausedAt) pausedAt = now;
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (pausedAt) {
        totalPaused += now - pausedAt;
        pausedAt = null;
      }
      if (startTs === null) startTs = now;
      const elapsed = now - startTs - totalPaused;

      if (!litDiscrepancy && elapsed >= 680) {
        litDiscrepancy = true;
        setDiscrepancyLit(true);
      }

      if (elapsed >= totalMs) {
        if (!litDiscrepancy) {
          litDiscrepancy = true;
          setDiscrepancyLit(true);
        }
        if (pulseGroupRef.current) pulseGroupRef.current.style.opacity = '0';
        setPulsePhase('done');
        return;
      }

      const segIdx = Math.min(Math.floor(elapsed / stepMs), layout.edges.length - 1);
      const localT = easeOutQuintic((elapsed - segIdx * stepMs) / stepMs);
      const activeEdge = layout.edges[segIdx];
      const pathEl = pathElsRef.current[activeEdge.id];

      if (pathEl && pulseGroupRef.current && typeof pathEl.getTotalLength === 'function') {
        const len = pathEl.getTotalLength();
        const pt = pathEl.getPointAtLength(len * localT);
        pulseGroupRef.current.setAttribute(
          'transform',
          `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`
        );
        pulseGroupRef.current.style.opacity = '1';

        const isExc = activeEdge.state === 'exception' && localT > 0.72;
        if (pulseDotRef.current) {
          pulseDotRef.current.setAttribute('fill', isExc ? '#FFB020' : '#19E68C');
        }
        if (pulseHaloRef.current) {
          pulseHaloRef.current.setAttribute(
            'fill',
            isExc ? 'rgba(255, 176, 32, 0.34)' : 'rgba(25, 230, 140, 0.3)'
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (pulseGroupRef.current) pulseGroupRef.current.style.opacity = '0';
    };
  }, [runSeqNonce, prefersReduced, isMobile, layout.edges, tabHidden]);

  if (isMobile || layout.edges.length === 0) return null;

  const isAnimatingDraw = runSeqNonce > 0 && !prefersReduced;

  return (
    <>
      <svg
        key={runSeqNonce}
        className="desk-pathways-svg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          {layout.edges.map((edge) => (
            <mask
              key={`mask-${edge.id}`}
              id={`${uid}-mask-${edge.id}`}
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width={layout.width}
              height={layout.height}
            >
              <path
                d={edge.d}
                fill="none"
                stroke="#ffffff"
                strokeWidth="14"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={isAnimatingDraw ? 100 : 0}
                className={isAnimatingDraw ? 'desk-mask-draw' : undefined}
                style={isAnimatingDraw ? { animationDelay: `${edge.delayMs}ms` } : undefined}
              />
            </mask>
          ))}
        </defs>

        {layout.edges.map((edge) => {
          const isMissing = edge.state === 'missing';
          const isConfirmed = edge.state === 'confirmed';
          const isIgnored = edge.state === 'ignored';
          const isException = edge.state === 'exception' && (discrepancyLit || isConfirmed);

          const strokeColor = isException || isConfirmed
            ? '#FFB020'
            : isMissing || isIgnored
              ? 'rgba(148, 163, 184, 0.65)'
              : '#22D3C5';

          const strokeDasharray = isException
            ? '7 5'
            : isMissing
              ? '6 6'
              : undefined;

          const showPulse =
            isException &&
            !prefersReduced &&
            !tabHidden &&
            (runSeqNonce === 0 || pulsePhase === 'done');

          const activeMask = isAnimatingDraw ? `url(#${uid}-mask-${edge.id})` : undefined;

          return (
            <g key={edge.id}>
              <path
                d={edge.d}
                fill="none"
                stroke="rgba(255, 176, 32, 0.34)"
                strokeWidth="9"
                strokeLinecap="round"
                style={{ opacity: isException || isConfirmed ? 1 : 0, transition: 'opacity 220ms cubic-bezier(0.23, 1, 0.32, 1)' }}
                mask={activeMask}
              />
              <path
                ref={(el) => {
                  if (el) pathElsRef.current[edge.id] = el;
                }}
                data-pathway-id={edge.id}
                data-pathway-state={edge.state}
                d={edge.d}
                fill="none"
                stroke={strokeColor}
                strokeWidth={isException || isConfirmed ? 3 : 2.4}
                strokeDasharray={strokeDasharray}
                strokeLinecap="round"
                strokeLinejoin="round"
                mask={activeMask}
                className={showPulse ? 'desk-pathway-amber-pulse' : undefined}
              />
            </g>
          );
        })}

        <g ref={pulseGroupRef} style={{ opacity: 0 }} pointerEvents="none">
          <circle ref={pulseHaloRef} cx="0" cy="0" r="10" fill="rgba(25, 230, 140, 0.3)" />
          <circle ref={pulseDotRef} cx="0" cy="0" r="4.5" fill="#19E68C" />
        </g>
      </svg>

      {/* Crisp HTML Tag Pills on Pathway Midpoints (e.g. "Confirmed" solid amber link tag) */}
      <div className="desk-pathway-tags" aria-hidden="true">
        {layout.edges.map((edge) => {
          if (!edge.tag) return null;
          return (
            <span
              key={`tag-${edge.id}`}
              data-pathway-tag={edge.id}
              className={`desk-pathway-tag desk-pathway-tag--${edge.state}`}
              style={{ left: `${edge.midX}px`, top: `${edge.midY}px` }}
            >
              {edge.tag}
            </span>
          );
        })}
      </div>
    </>
  );
}
