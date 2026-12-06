import {
  EVIDENCE_DOCUMENTS,
  EVIDENCE_RELATIONSHIPS,
  formatINRFromPaise,
} from '../../data/evidenceCaseData.js';

export function EvidenceInspector({
  selectedDocId,
  selectedRelId,
  onSelectRelationship,
  onSelectDoc,
}) {
  const doc =
    EVIDENCE_DOCUMENTS.find((item) => item.id === selectedDocId) ||
    EVIDENCE_DOCUMENTS[1];

  const docRelationships = EVIDENCE_RELATIONSHIPS.filter(
    (rel) => rel.fromId === doc.id || rel.toId === doc.id
  );

  const isReview = doc.status === 'review';

  return (
    <section
      className={[
        'glass-panel',
        'glass-panel--selected-doc',
        isReview ? 'glass-panel--amber' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-labelledby="inspector-heading"
    >
      <div className="glass-panel__header">
        <div>
          <h2 className="glass-panel__title" id="inspector-heading">
            Document Inspector
          </h2>
          <p className="glass-panel__subtitle">
            {doc.category} · {doc.evidenceRef}
          </p>
        </div>

        <span className={`status-chip status-chip--${doc.status}`}>
          {doc.statusLabel}
        </span>
      </div>

      <div className="inspector-doc-meta">
        <span className="inspector-doc-code">{doc.code}</span>
        {doc.amountPaise !== null ? (
          <span className="inspector-doc-amount">
            {formatINRFromPaise(doc.amountPaise)}
          </span>
        ) : (
          <span className="status-chip status-chip--context">No direct sum</span>
        )}
      </div>

      <p className="inspector-summary">{doc.summary}</p>

      <dl className="inspector-fields">
        {doc.fields.map((field) => (
          <div key={field.label} className="inspector-field">
            <dt className="inspector-field__label">{field.label}</dt>
            <dd className="inspector-field__value">{field.value}</dd>
          </div>
        ))}
      </dl>

      {docRelationships.length > 0 && (
        <div>
          <div className="glass-panel__subtitle" style={{ marginBottom: 6 }}>
            Cross-document links
          </div>
          <div className="inspector-links">
            {docRelationships.map((rel) => {
              const targetId = rel.fromId === doc.id ? rel.toId : rel.fromId;
              const targetDoc = EVIDENCE_DOCUMENTS.find((d) => d.id === targetId);
              const isRelActive = selectedRelId === rel.id;

              return (
                <button
                  key={rel.id}
                  type="button"
                  className={[
                    'inspector-link-btn',
                    isRelActive ? 'inspector-link-btn--active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => {
                    onSelectRelationship(rel.id);
                    if (targetDoc) onSelectDoc(targetDoc.id);
                  }}
                >
                  <span>{rel.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
