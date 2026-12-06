import { useRef } from 'react';
import deskBackgroundUrl from '../../assets/svg/evidence-desk/desk-background.svg';
import {
  EVIDENCE_DOCUMENTS,
  EVIDENCE_RELATIONSHIPS,
} from '../../data/evidenceCaseData.js';
import { EvidenceConnections } from './EvidenceConnections.jsx';
import { EvidenceDocument } from './EvidenceDocument.jsx';

export function EvidenceBoard({
  selectedDocId,
  selectedRelId,
  searchQuery,
  matchedDocIds,
  onSelectDoc,
  onSelectRelationship,
}) {
  const stageRef = useRef(null);
  const docRefs = useRef({});

  const activeRel = EVIDENCE_RELATIONSHIPS.find((r) => r.id === selectedRelId);

  return (
    <section className="evidence-board" aria-label="Evidence Intelligence Investigation Desk">
      <header className="evidence-board__toolbar">
        <div className="evidence-board__heading-group">
          <h2 className="evidence-board__title">Connected Evidence Canvas</h2>
          <p className="evidence-board__subtitle">
            Click any document artifact or relationship node to inspect line-item verification.
          </p>
        </div>

        <div className="evidence-board__legend" aria-label="Evidence signal legend">
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--emerald" aria-hidden="true" />
            <span>Verified link</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--amber" aria-hidden="true" />
            <span>Human review / Discrepancy</span>
          </span>
        </div>
      </header>

      <div className="evidence-board__stage" ref={stageRef}>
        <img
          src={deskBackgroundUrl}
          alt=""
          aria-hidden="true"
          className="evidence-board__backdrop"
        />

        <div className="evidence-board__canvas">
          {EVIDENCE_DOCUMENTS.map((doc) => {
            const hasSearch = Boolean(searchQuery.trim());
            const isMatch = matchedDocIds ? matchedDocIds.has(doc.id) : false;
            const isDimmed = hasSearch && !isMatch;

            return (
              <EvidenceDocument
                key={doc.id}
                doc={doc}
                docRef={(el) => {
                  if (el) docRefs.current[doc.id] = el;
                  else delete docRefs.current[doc.id];
                }}
                isSelected={selectedDocId === doc.id}
                isDimmed={isDimmed}
                isSearchMatch={hasSearch && isMatch}
                onSelect={onSelectDoc}
                onSelectRelationship={onSelectRelationship}
              />
            );
          })}
        </div>

        <EvidenceConnections
          stageRef={stageRef}
          docRefs={docRefs}
          selectedDocId={selectedDocId}
          selectedRelId={selectedRelId}
          matchedDocIds={matchedDocIds}
          onSelectRelationship={onSelectRelationship}
        />
      </div>

      <footer
        className={[
          'evidence-board__banner',
          activeRel?.tone === 'review' ? 'evidence-board__banner--discrepancy' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-live="polite"
      >
        {activeRel ? (
          <>
            <span className="evidence-board__banner-title">{activeRel.title}</span>
            <span>{activeRel.detail}</span>
          </>
        ) : (
          <>
            <span className="evidence-board__banner-title">
              5 Evidence Artifacts · 4 Cross-Document Links
            </span>
            <span>
              Delivery Challan LR-8821 shows 90 of 100 units acknowledged; ₹20,000 variance held for review.
            </span>
          </>
        )}
      </footer>
    </section>
  );
}
