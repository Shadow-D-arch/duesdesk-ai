import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, HelpCircle, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { HELP_ENTRIES } from '../../data/helpContent.js';
import { computeNextStepGuidance, searchHelpEntries } from '../../utils/helpGuide.js';
import { useHelp } from '../../context/HelpContext.jsx';

export function HelpDrawer() {
  const {
    isOpen,
    activeEntryId,
    activeCase,
    closeHelp,
    triggerNextStepAction,
  } = useHelp();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [expandedAccordionIds, setExpandedAccordionIds] = useState(() => new Set());
  const drawerRef = useRef(null);
  const closeBtnRef = useRef(null);
  const entryRefs = useRef({});

  useEffect(() => {
    if (!isOpen) return undefined;

    if (activeEntryId) {
      setExpandedAccordionIds(new Set([activeEntryId]));
    }

    const focusTimer = setTimeout(() => {
      if (activeEntryId && entryRefs.current[activeEntryId]) {
        entryRefs.current[activeEntryId].scrollIntoView?.({ block: 'nearest' });
        entryRefs.current[activeEntryId].focus();
      } else {
        closeBtnRef.current?.focus();
      }
    }, 10);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeHelp();
        return;
      }

      if (event.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, activeEntryId, closeHelp]);

  if (!isOpen) return null;

  const trimmedQuery = query.trim();
  const searchResults = trimmedQuery ? searchHelpEntries(trimmedQuery, HELP_ENTRIES, 3) : [];
  const nextStep = computeNextStepGuidance(activeCase);

  function toggleAccordion(entryId) {
    setExpandedAccordionIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) {
        next.delete(entryId);
      } else {
        next.add(entryId);
      }
      return next;
    });
  }

  function handleNextStepClick() {
    if (!activeCase || nextStep.actionType === 'home_new') {
      closeHelp();
      navigate('/cases/new');
      return;
    }
    triggerNextStepAction(nextStep);
  }

  return (
    <div
      className="help-drawer-backdrop"
      data-help-backdrop
      onClick={(e) => {
        if (e.target === e.currentTarget) closeHelp();
      }}
    >
      <aside
        ref={drawerRef}
        className="help-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-drawer-title"
        data-help-drawer
      >
        <div className="help-drawer__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <HelpCircle size={18} color="var(--dd-teal)" aria-hidden="true" />
            <h2 className="panel__title" id="help-drawer-title">
              DuesDesk Guide &amp; Help
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn--compact"
            data-help-close
            aria-label="Close help drawer"
            onClick={closeHelp}
          >
            <X size={14} aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        <div className="help-drawer__body">
          {/* (a) What should I do now? */}
          <section className="panel panel--amber" style={{ padding: 13, gap: 8 }} data-help-next-step>
            <strong style={{ fontSize: 13 }}>What should I do now?</strong>
            <p className="field-hint" style={{ color: 'var(--dd-ink-primary)', fontSize: 13 }}>
              {nextStep.summary}
            </p>
            <div>
              <button
                type="button"
                className="btn btn--primary btn--compact"
                data-help-next-action
                onClick={handleNextStepClick}
              >
                {nextStep.buttonLabel}
              </button>
            </div>
          </section>

          {/* (b) Ask a question */}
          <section className="panel" style={{ padding: 13, gap: 10 }} data-help-search-section>
            <div>
              <label htmlFor="help-search-input" className="field-label">
                Ask a question
              </label>
              <div className="help-search-box">
                <Search size={14} color="var(--dd-ink-muted)" aria-hidden="true" />
                <input
                  id="help-search-input"
                  data-help-search-input
                  type="search"
                  className="field-input"
                  placeholder="Type keywords (e.g., 20,000, mark missing, legal advice)..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <p className="field-hint" style={{ marginTop: 4 }}>
                Answers come from DuesDesk&apos;s built-in guide. This is not legal advice.
              </p>
            </div>

            {trimmedQuery && (
              <div style={{ display: 'grid', gap: 8 }} data-help-search-results>
                {searchResults.length === 0 ? (
                  <div className="recon-check-card" role="status" data-help-no-match>
                    <strong>I could not find that in the guide</strong>
                    <span className="field-hint">
                      Browse all built-in topics below:
                    </span>
                    <div className="btn-group" style={{ marginTop: 4 }}>
                      {HELP_ENTRIES.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className="btn btn--compact"
                          onClick={() => {
                            setQuery('');
                            setExpandedAccordionIds(new Set([entry.id]));
                            setTimeout(() => {
                              entryRefs.current[entry.id]?.scrollIntoView?.({ block: 'nearest' });
                              entryRefs.current[entry.id]?.focus();
                            }, 0);
                          }}
                        >
                          {entry.title}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  searchResults.map((entry) => (
                    <div
                      key={entry.id}
                      className="recon-check-card"
                      data-help-answer={entry.id}
                    >
                      <strong style={{ fontSize: 13, color: 'var(--dd-teal)' }}>
                        {entry.title}
                      </strong>
                      <p className="field-hint" style={{ color: 'var(--dd-ink-primary)', lineHeight: 1.5 }}>
                        {entry.body}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          {/* (c) Guide accordion */}
          <section className="panel" style={{ padding: 13, gap: 8 }} data-help-guide-accordion>
            <strong style={{ fontSize: 13 }}>Guide ({HELP_ENTRIES.length} topics)</strong>
            <div style={{ display: 'grid', gap: 6 }}>
              {HELP_ENTRIES.map((entry) => {
                const expanded = expandedAccordionIds.has(entry.id);
                return (
                  <div
                    key={entry.id}
                    className={`help-accordion-item${expanded ? ' help-accordion-item--open' : ''}`}
                    data-help-entry={entry.id}
                  >
                    <button
                      ref={(el) => {
                        entryRefs.current[entry.id] = el;
                      }}
                      type="button"
                      className="help-accordion-trigger"
                      aria-expanded={expanded}
                      onClick={() => toggleAccordion(entry.id)}
                    >
                      <span>{entry.title}</span>
                      {expanded ? (
                        <ChevronDown size={14} aria-hidden="true" />
                      ) : (
                        <ChevronRight size={14} aria-hidden="true" />
                      )}
                    </button>
                    {expanded && (
                      <div className="help-accordion-body">
                        <p className="field-hint" style={{ color: 'var(--dd-ink-secondary)', lineHeight: 1.55 }}>
                          {entry.body}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
