import { useEffect, useState } from 'react';
import { EVIDENCE_RELATIONSHIPS } from '../../data/evidenceCaseData.js';

function getPortPoint(rect, stageRect, side, offsetRatio = 0.5) {
  const left = rect.left - stageRect.left;
  const top = rect.top - stageRect.top;
  const w = rect.width;
  const h = rect.height;

  switch (side) {
    case 'left':
      return { x: left, y: top + h * offsetRatio };
    case 'right':
      return { x: left + w, y: top + h * offsetRatio };
    case 'top':
      return { x: left + w * offsetRatio, y: top };
    case 'bottom':
    default:
      return { x: left + w * offsetRatio, y: top + h };
  }
}

function getRoutingConfig(relId) {
  switch (relId) {
    case 'po-to-invoice':
      return { fromSide: 'right', toSide: 'left', fromOffset: 0.56, toOffset: 0.3 };
    case 'payment-to-invoice':
      return { fromSide: 'right', toSide: 'left', fromOffset: 0.42, toOffset: 0.72 };
    case 'invoice-to-delivery':
      return { fromSide: 'right', toSide: 'left', fromOffset: 0.46, toOffset: 0.56 };
    case 'delivery-to-correspondence':
      return { fromSide: 'bottom', toSide: 'top', fromOffset: 0.5, toOffset: 0.5 };
    default:
      return { fromSide: 'right', toSide: 'left', fromOffset: 0.5, toOffset: 0.5 };
  }
}

function buildCircuitPath(p1, p2, fromSide, toSide) {
  // Vertical channel (Delivery -> Buyer Correspondence)
  if ((fromSide === 'bottom' && toSide === 'top') || (fromSide === 'top' && toSide === 'bottom')) {
    const midY = Math.round((p1.y + p2.y) / 2);
    return {
      d: `M ${p1.x} ${p1.y} L ${p1.x} ${midY} L ${p2.x} ${midY} L ${p2.x} ${p2.y}`,
      pill: { x: Math.round((p1.x + p2.x) / 2), y: midY },
    };
  }

  // Horizontal -> stepped elbow channel (Left/Right columns to center Invoice)
  const midX = Math.round((p1.x + p2.x) / 2);
  const midY = Math.round((p1.y + p2.y) / 2);
  return {
    d: `M ${p1.x} ${p1.y} L ${midX} ${p1.y} L ${midX} ${p2.y} L ${p2.x} ${p2.y}`,
    pill: { x: midX, y: midY },
  };
}

export function EvidenceConnections({
  stageRef,
  docRefs,
  selectedDocId,
  selectedRelId,
  matchedDocIds,
  onSelectRelationship,
}) {
  const [geometry, setGeometry] = useState({ width: 960, height: 605, edges: [] });

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return undefined;

    function measure() {
      const stageRect = stageEl.getBoundingClientRect();
      if (!stageRect.width || !stageRect.height) return;

      const edges = [];
      for (const rel of EVIDENCE_RELATIONSHIPS) {
        const fromEl = docRefs.current[rel.fromId];
        const toEl = docRefs.current[rel.toId];
        if (!fromEl || !toEl) continue;

        const fromRect = fromEl.getBoundingClientRect();
        const toRect = toEl.getBoundingClientRect();
        const { fromSide, toSide, fromOffset, toOffset } = getRoutingConfig(rel.id);

        const p1 = getPortPoint(fromRect, stageRect, fromSide, fromOffset);
        const p2 = getPortPoint(toRect, stageRect, toSide, toOffset);
        const { d, pill } = buildCircuitPath(p1, p2, fromSide, toSide);

        edges.push({
          ...rel,
          d,
          p1,
          p2,
          pill,
        });
      }

      setGeometry({
        width: Math.round(stageRect.width),
        height: Math.round(stageRect.height),
        edges,
      });
    }

    measure();
    const rafId = requestAnimationFrame(measure);

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(stageEl);
    Object.values(docRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [stageRef, docRefs]);

  return (
    <>
      <svg
        className="evidence-connections"
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <filter id="dd-edge-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <marker
            id="dd-arrow-verified"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M 0 1 L 7 4 L 0 7 Z" fill="#34d399" />
          </marker>

          <marker
            id="dd-arrow-discrepancy"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path d="M 0 1 L 7 4 L 0 7 Z" fill="#fbbf24" />
          </marker>
        </defs>

        {geometry.edges.map((edge, idx) => {
          const isDiscrepancy = edge.tone === 'review';
          const isActive =
            selectedRelId === edge.id ||
            (selectedDocId &&
              (edge.fromId === selectedDocId || edge.toId === selectedDocId));

          const hasSearchFilter = matchedDocIds !== null;
          const matchesSearch =
            !hasSearchFilter ||
            matchedDocIds.has(edge.fromId) ||
            matchedDocIds.has(edge.toId);

          const baseColor = isDiscrepancy ? '#fbbf24' : '#2dd4bf';
          const opacity = !matchesSearch ? 0.2 : isActive ? 1 : 0.72;
          const markerEnd = isDiscrepancy
            ? 'url(#dd-arrow-discrepancy)'
            : 'url(#dd-arrow-verified)';

          return (
            <g key={edge.id} opacity={opacity}>
              <path
                d={edge.d}
                fill="none"
                stroke={baseColor}
                strokeWidth={isActive ? 2.6 : 1.9}
                strokeDasharray={isDiscrepancy ? '7 5' : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#dd-edge-glow)"
                markerEnd={markerEnd}
              />

              <path
                d={edge.d}
                fill="none"
                stroke={isDiscrepancy ? '#fef3c7' : '#a7f3d0'}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="evidence-path-pulse"
                style={{ animationDelay: `${idx * 0.45}s` }}
              />

              <circle
                cx={edge.p1.x}
                cy={edge.p1.y}
                r="4"
                fill="#061210"
                stroke={baseColor}
                strokeWidth="2"
              />
              <circle
                cx={edge.p2.x}
                cy={edge.p2.y}
                r="4"
                fill="#061210"
                stroke={baseColor}
                strokeWidth="2"
              />
            </g>
          );
        })}
      </svg>

      <div className="evidence-connections__pill-layer">
        {geometry.edges.map((edge) => {
          const isDiscrepancy = edge.tone === 'review';
          const isActive = selectedRelId === edge.id;
          const hasSearchFilter = matchedDocIds !== null;
          const matchesSearch =
            !hasSearchFilter ||
            matchedDocIds.has(edge.fromId) ||
            matchedDocIds.has(edge.toId);

          return (
            <button
              key={edge.id}
              type="button"
              className={[
                'connection-pill',
                isDiscrepancy ? 'connection-pill--discrepancy' : '',
                isActive ? 'connection-pill--active' : '',
                !matchesSearch ? 'connection-pill--dimmed' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                left: `${edge.pill.x}px`,
                top: `${edge.pill.y}px`,
              }}
              aria-pressed={isActive}
              title={edge.title}
              onClick={() => onSelectRelationship(edge.id)}
            >
              <span>{edge.pillText}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
