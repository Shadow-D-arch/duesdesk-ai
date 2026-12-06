import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Download, MoreHorizontal, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatINR } from '@shared/constants/money.js';
import { StatusBadge } from '../common/StatusBadge.jsx';
import {
  findCaseFormatWarnings,
  resolveDefaultLandingStage,
} from '../../utils/workspaceActions.js';

export function CaseListTable({
  cases,
  devMode = false,
  onDeleteCase,
  onExportJson,
}) {
  const navigate = useNavigate();
  const [openMenuCaseId, setOpenMenuCaseId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const menuTriggerRefs = useRef(new Map());
  const restoreFocusCaseIdRef = useRef(null);
  const cancelBtnRef = useRef(null);
  const modalRef = useRef(null);

  useEffect(() => {
    if (!openMenuCaseId) return undefined;
    function handleDocMouseDown(e) {
      if (!e.target.closest('[data-case-overflow-wrap]')) {
        setOpenMenuCaseId(null);
      }
    }
    function handleMenuKeyDown(e) {
      if (e.key === 'Escape') {
        const prevId = openMenuCaseId;
        setOpenMenuCaseId(null);
        menuTriggerRefs.current.get(prevId)?.focus();
      }
    }
    document.addEventListener('mousedown', handleDocMouseDown);
    document.addEventListener('keydown', handleMenuKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleDocMouseDown);
      document.removeEventListener('keydown', handleMenuKeyDown);
    };
  }, [openMenuCaseId]);

  useEffect(() => {
    if (!deleteTarget) return undefined;
    cancelBtnRef.current?.focus();

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDeleteModal();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [deleteTarget]);

  function openDeleteConfirm(item) {
    restoreFocusCaseIdRef.current = item.id;
    setOpenMenuCaseId(null);
    setDeleteTarget(item);
  }

  function closeDeleteModal() {
    const restoreId = restoreFocusCaseIdRef.current;
    setDeleteTarget(null);
    requestAnimationFrame(() => {
      if (restoreId) {
        menuTriggerRefs.current.get(restoreId)?.focus();
      }
    });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);
    await onDeleteCase(targetId);
  }

  if (cases.length === 0) {
    return (
      <div className="panel">
        <p className="panel__sub">
          No cases match this view yet. Click &quot;New Case&quot; or &quot;Try a sample case&quot; above.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="case-list">
        {cases.map((item) => {
          const isMenuOpen = openMenuCaseId === item.id;
          const landingStage = resolveDefaultLandingStage(item);
          const caseTargetUrl = `/cases/${item.id}?stage=${landingStage}`;
          return (
            <article
              key={item.id}
              data-case-card={item.id}
              className="case-card case-card--interactive"
              onClick={(e) => {
                if (
                  e.target.closest(
                    'a, button, [data-case-overflow-wrap], [role="menu"]'
                  )
                ) {
                  return;
                }
                navigate(caseTargetUrl);
              }}
            >
              <div className="case-card__top">
                <div>
                  <Link to={caseTargetUrl} className="case-card__title">
                    {item.title}
                  </Link>
                  <div className="case-card__meta">
                    <span>Buyer: {item.buyerName}</span>
                    <span className="mono">Ref: {item.invoiceRef}</span>
                    <span className="mono">
                      Due: {item.dueDate || 'not established'}
                    </span>
                    {item.syntheticTag && <span>{item.syntheticTag}</span>}
                    {findCaseFormatWarnings(item).length > 0 && (
                      <span
                        className="status-chip status-chip--review"
                        data-case-legacy-warning={item.id}
                      >
                        Some details do not meet current format rules
                      </span>
                    )}
                  </div>
                </div>

                <StatusBadge status={item.status} />
              </div>

              <div className="case-card__figures">
                <div className="case-mini-stat">
                  <span>Claimed balance</span>
                  <strong className="mono">
                    {formatINR(item.financials.invoiceBalanceClaimedPaise)}
                  </strong>
                </div>
                <div className="case-mini-stat">
                  <span>Under review</span>
                  <strong
                    className="mono"
                    style={{
                      color:
                        item.financials.discrepancyUnderReviewPaise > 0
                          ? 'var(--dd-amber-soft)'
                          : undefined,
                    }}
                  >
                    {formatINR(item.financials.discrepancyUnderReviewPaise)}
                  </strong>
                </div>
                <div className="case-mini-stat">
                  <span>Undisputed (info)</span>
                  <strong className="mono">
                    {item.financials.undisputedDeliveredBalancePaise !== null
                      ? formatINR(item.financials.undisputedDeliveredBalancePaise)
                      : 'Missing proof'}
                  </strong>
                </div>
              </div>

              <div className="case-card__footer" data-case-overflow-wrap>
                <div className="btn-group">
                  <Link
                    to={caseTargetUrl}
                    className="btn btn--primary btn--compact"
                    data-open-case={item.id}
                  >
                    <span>Open</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  {devMode && (
                    <button
                      type="button"
                      className="btn btn--compact"
                      data-export-json={item.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onExportJson(item);
                      }}
                    >
                      <Download size={13} aria-hidden="true" />
                      <span>Export JSON</span>
                    </button>
                  )}
                </div>

                <div className="overflow-menu-wrap">
                  <button
                    ref={(el) => {
                      if (el) menuTriggerRefs.current.set(item.id, el);
                      else menuTriggerRefs.current.delete(item.id);
                    }}
                    type="button"
                    className="btn btn--compact"
                    data-case-menu-trigger={item.id}
                    aria-label={`More actions for ${item.title}`}
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenuCaseId((prev) =>
                        prev === item.id ? null : item.id
                      );
                    }}
                  >
                    <MoreHorizontal size={15} aria-hidden="true" />
                  </button>

                  {isMenuOpen && (
                    <div
                      role="menu"
                      aria-label={`Actions for ${item.title}`}
                      className="overflow-menu-popover"
                      data-case-menu-popover={item.id}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="overflow-menu-item overflow-menu-item--danger"
                        data-case-menu-delete={item.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          openDeleteConfirm(item);
                        }}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>Delete case</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDeleteModal();
          }}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-case-dialog-title"
            aria-describedby="delete-case-dialog-desc"
            className="panel panel--danger modal-dialog"
            data-delete-case-dialog
          >
            <h2 id="delete-case-dialog-title" className="panel__title">
              Delete this case?
            </h2>
            <p id="delete-case-dialog-desc" className="panel__sub">
              You are about to remove <strong>{deleteTarget.title}</strong> ({deleteTarget.invoiceRef}) from local browser storage. This cannot be undone.
            </p>
            <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
              <button
                ref={cancelBtnRef}
                type="button"
                className="btn"
                data-delete-case-cancel
                onClick={closeDeleteModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--danger"
                data-delete-case-confirm
                onClick={confirmDelete}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Delete case</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
