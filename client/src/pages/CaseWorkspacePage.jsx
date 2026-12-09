import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { DOCUMENT_TYPES } from '@shared/constants/caseStatuses.js';
import {
  isIrrelevantDocumentRecord,
  isUncertainDocumentRecord,
  normalizeDocumentCategory,
  RELEVANCE_STATUSES,
} from '@shared/constants/documentRelevance.js';
import { buildDeskNodes } from '../components/desk-view/DeskGrid.jsx';
import { DeskInspectorPanel } from '../components/desk-view/DeskInspectorPanel.jsx';
import { EvidenceIntelligenceDesk } from '../components/desk-view/EvidenceIntelligenceDesk.jsx';
import { ExtractValidateStage } from '../components/workspace/ExtractValidateStage.jsx';
import { ReconcileStage } from '../components/workspace/ReconcileStage.jsx';
import { ReviewStage } from '../components/workspace/ReviewStage.jsx';
import { StageRail } from '../components/workspace/StageRail.jsx';
import { StickyActionBar } from '../components/workspace/StickyActionBar.jsx';
import { UploadStage } from '../components/workspace/UploadStage.jsx';
import { WorkspaceHeader } from '../components/workspace/WorkspaceHeader.jsx';
import { useCaseStore } from '../context/CaseStoreContext.jsx';
import { useHelp } from '../context/HelpContext.jsx';
import { createSyntheticCaseB } from '../data/syntheticCases.js';
import { useReducedMotionAndViewport } from '../hooks/useReducedMotion.js';
import { api } from '../services/api.js';
import { fetchOfficialGuidance } from '../services/guidanceService.js';
import { resolveDevMode } from '../utils/devMode.js';
import {
  getValidationGateState,
  isDocumentVerified,
  isNotPresentField,
} from '../utils/extractionStatus.js';
import { nowLocalTimestamp, todayLocalISO } from '../utils/localDate.js';
import {
  applyDraftMutation,
  buildReminderDraft,
  canApproveDraft,
  getReminderAmountOptions,
  reconcileDraftOnFinancialChange,
} from '../utils/recoveryReport.js';
import {
  checkCaseDetailsAgainstInvoice,
  clampStageToAllowed,
  getFurthestAllowedStage,
  getStageProgressState,
  getStickyActionBarState,
  syncDatesFromVerifiedInvoiceFields,
} from '../utils/workspaceActions.js';

export function CaseWorkspacePage() {
  const { caseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { cases, loading, migrationWarning, updateCase, exportCaseJson } = useCaseStore();
  const { registerCaseContext } = useHelp();
  const { prefersReduced, isMobile, shouldDefaultToList } = useReducedMotionAndViewport();

  const devMode = resolveDevMode(location.search);
  const caseRecord = cases.find((c) => c.id === caseId) || null;

  const [userViewMode, setUserViewMode] = useState(null);
  const [inspectedDocId, setInspectedDocId] = useState(null);
  const lastCaseIdRef = useRef(null);
  const lastStageRef = useRef(null);
  const lastReconcileTriggerRef = useRef(null);
  const rightPaneRef = useRef(null);
  const stageHeadingRef = useRef(null);
  const firstNeedsReviewRef = useRef(null);
  const caseDetailsCheckRef = useRef(null);
  const decisionSectionRef = useRef(null);

  const [inMemoryFiles, setInMemoryFiles] = useState({});
  const [inMemoryFileHashes, setInMemoryFileHashes] = useState({});
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [fetchingGuidanceCaseId, setFetchingGuidanceCaseId] = useState(null);
  const [guidanceProgress, setGuidanceProgress] = useState(null);
  const [reconcileRunNonce, setReconcileRunNonce] = useState(0);
  const [paymentCountUpNonce, setPaymentCountUpNonce] = useState(0);
  const [extractionRunNonce, setExtractionRunNonce] = useState(0);
  const [undoMissingState, setUndoMissingState] = useState(null);
  const undoTimerRef = useRef(null);

  const clearUndoMissing = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoMissingState(null);
  }, []);

  useEffect(() => () => clearUndoMissing(), [clearUndoMissing]);

  const viewMode =
    devMode && userViewMode ? userViewMode : shouldDefaultToList ? 'list' : 'desk';
  const requestedStage = searchParams.get('stage');
  const lastRequestedStageRef = useRef(null);
  const rawStageCandidate =
    requestedStage &&
    requestedStage !== lastRequestedStageRef.current &&
    ['upload', 'extract', 'validate', 'reconcile', 'review'].includes(requestedStage)
      ? requestedStage
      : caseRecord?.activeStage || 'upload';
  const activeStage = caseRecord
    ? clampStageToAllowed(rawStageCandidate, caseRecord)
    : 'upload';

  const stages = useMemo(
    () =>
      caseRecord
        ? getStageProgressState({ ...caseRecord, activeStage })
        : [],
    [caseRecord, activeStage]
  );

  const stickyAction = useMemo(
    () =>
      getStickyActionBarState(
        caseRecord ? { ...caseRecord, activeStage } : caseRecord,
        {
          stagedFileCount: Object.keys(inMemoryFiles).length,
          extracting,
        }
      ),
    [caseRecord, activeStage, inMemoryFiles, extracting]
  );

  const deskNodes = useMemo(
    () => (caseRecord ? buildDeskNodes(caseRecord) : []),
    [caseRecord]
  );
  const inspectedNode = useMemo(
    () => (inspectedDocId ? deskNodes.find((n) => n.id === inspectedDocId) || null : null),
    [deskNodes, inspectedDocId]
  );

  useEffect(() => {
    if (!caseRecord) return;
    if (
      requestedStage &&
      ['upload', 'extract', 'validate', 'reconcile', 'review'].includes(requestedStage)
    ) {
      const clamped = clampStageToAllowed(requestedStage, caseRecord);
      lastRequestedStageRef.current = clamped;
      if (caseRecord.activeStage !== clamped) {
        updateCase(caseRecord.id, (prev) => ({
          ...prev,
          activeStage: clampStageToAllowed(requestedStage, prev),
        }));
      }
      if (requestedStage !== clamped) {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set('stage', clamped);
        setSearchParams(nextParams, { replace: true });
      }
    } else {
      lastRequestedStageRef.current = null;
      if (caseRecord.activeStage && caseRecord.activeStage !== activeStage) {
        updateCase(caseRecord.id, (prev) => ({
          ...prev,
          activeStage: clampStageToAllowed(prev.activeStage, prev),
        }));
      }
    }
  }, [caseRecord, requestedStage, activeStage, updateCase, searchParams, setSearchParams]);

  useEffect(() => {
    if (!caseRecord) return;
    if (lastCaseIdRef.current !== caseRecord.id) {
      lastCaseIdRef.current = caseRecord.id;
      lastStageRef.current = caseRecord.activeStage || 'upload';
      lastReconcileTriggerRef.current = null;
      setInspectedDocId(null);
    }
  }, [caseRecord]);

  useEffect(() => {
    if (!caseRecord) return;
    const prevStage = lastStageRef.current;
    if (prevStage && prevStage !== activeStage) {
      lastStageRef.current = activeStage;
      const scrollBehavior = prefersReduced ? 'auto' : 'smooth';
      if (rightPaneRef.current && rightPaneRef.current.scrollHeight > rightPaneRef.current.clientHeight) {
        rightPaneRef.current.scrollTo({ top: 0, behavior: scrollBehavior });
      }
      requestAnimationFrame(() => {
        if (stageHeadingRef.current) {
          stageHeadingRef.current.focus({ preventScroll: true });
          if (!rightPaneRef.current || rightPaneRef.current.scrollHeight <= rightPaneRef.current.clientHeight) {
            stageHeadingRef.current.scrollIntoView?.({
              behavior: scrollBehavior,
              block: 'start',
            });
          }
        }
      });
    } else {
      lastStageRef.current = activeStage;
    }

    if (activeStage === 'reconcile') {
      const reconKey = `${caseRecord.id}:reconcile`;
      if (lastReconcileTriggerRef.current !== reconKey) {
        lastReconcileTriggerRef.current = reconKey;
        setReconcileRunNonce((n) => n + 1);
      }
    } else {
      lastReconcileTriggerRef.current = null;
    }
  }, [caseRecord, activeStage, prefersReduced]);

  const handleSelectStage = useCallback(
    (stageId) => {
      clearUndoMissing();
      if (!caseRecord) return;
      const safeStage = clampStageToAllowed(stageId, caseRecord);
      if (safeStage === 'reconcile') {
        setReconcileRunNonce((n) => n + 1);
      }
      updateCase(caseRecord.id, (prev) => ({
        ...prev,
        activeStage: clampStageToAllowed(stageId, prev),
      }));
      if (searchParams.get('stage')) {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set('stage', safeStage);
        setSearchParams(nextParams, { replace: true });
      }
    },
    [caseRecord, clearUndoMissing, searchParams, setSearchParams, updateCase]
  );

  function handleInspectDoc(docId) {
    setInspectedDocId(docId);
    const scrollBehavior = prefersReduced ? 'auto' : 'smooth';
    if (rightPaneRef.current) {
      rightPaneRef.current.scrollTo({ top: 0, behavior: scrollBehavior });
    }
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: scrollBehavior });
    }
  }

  const focusFirstNeedsReview = useCallback(() => {
    setTimeout(() => {
      const targetRow = firstNeedsReviewRef.current;
      if (!targetRow) return;
      const scrollBehavior = prefersReduced ? 'auto' : 'smooth';
      targetRow.scrollIntoView?.({ behavior: scrollBehavior, block: 'center' });
      const actionBtn = targetRow.querySelector('button, input');
      if (actionBtn) {
        actionBtn.focus({ preventScroll: true });
      } else {
        targetRow.focus({ preventScroll: true });
      }
    }, 60);
  }, [prefersReduced]);

  const focusDecisionSection = useCallback(() => {
    setTimeout(() => {
      const scrollBehavior = prefersReduced ? 'auto' : 'smooth';
      const targetEl = decisionSectionRef.current;
      if (!targetEl) return;
      targetEl.scrollIntoView?.({ behavior: scrollBehavior, block: 'start' });
      const firstBtn = targetEl.querySelector('button:not([disabled])');
      (firstBtn || targetEl).focus({ preventScroll: true });
    }, 60);
  }, [prefersReduced]);

  const handleChecklistAction = useCallback(
    (action) => {
      if (!caseRecord) return;
      if (action === 'upload') {
        handleSelectStage('upload');
        return;
      }
      if (action === 'reconcile_decision') {
        handleSelectStage('reconcile');
        focusDecisionSection();
        return;
      }
      if (action === 'extract_review') {
        handleSelectStage('extract');
        focusFirstNeedsReview();
      }
    },
    [caseRecord, focusDecisionSection, focusFirstNeedsReview, handleSelectStage]
  );

  const handleHelpNextStepAction = useCallback(
    (guidance) => {
      if (!caseRecord || !guidance) return;
      if (guidance.stageId) {
        handleSelectStage(guidance.stageId);
      }
      if (guidance.actionType === 'first_needs_review') {
        focusFirstNeedsReview();
      } else if (guidance.actionType === 'reconcile_decision') {
        focusDecisionSection();
      } else if (guidance.actionType === 'case_details_check') {
        setTimeout(() => {
          caseDetailsCheckRef.current?.scrollIntoView?.({
            behavior: prefersReduced ? 'auto' : 'smooth',
            block: 'start',
          });
          caseDetailsCheckRef.current?.focus({ preventScroll: true });
        }, 60);
      }
    },
    [caseRecord, focusDecisionSection, focusFirstNeedsReview, handleSelectStage, prefersReduced]
  );

  useEffect(() => {
    if (!caseRecord) return undefined;
    registerCaseContext(caseRecord, handleHelpNextStepAction);
    return () => registerCaseContext(null, null);
  }, [caseRecord, handleHelpNextStepAction, registerCaseContext]);

  if (loading) {
    return (
      <main className="page-container" id="main-content">
        <div className="panel">
          <p className="panel__sub">Loading case workspace…</p>
        </div>
      </main>
    );
  }

  if (!caseRecord) {
    return (
      <main className="page-container" id="main-content">
        <div className="panel">
          <h1 className="panel__title">Case not found</h1>
          <p className="panel__sub">
            The requested case does not exist in local storage (or was deleted).
          </p>
          <Link to="/" className="btn btn--primary" style={{ justifySelf: 'start' }}>
            Return to Home / Cases
          </Link>
        </div>
      </main>
    );
  }

  function handleAddFiles(acceptedFiles, { replaceExisting = false } = {}) {
    const newDocs = [];
    const memoryAdditions = {};
    const hashAdditions = {};

    acceptedFiles.forEach((item, idx) => {
      const id = `doc-mem-${Date.now()}-${idx}`;
      const typeMeta = DOCUMENT_TYPES.find((t) => t.id === item.type);
      memoryAdditions[id] = item.file;
      if (item.sha256Hex) hashAdditions[id] = item.sha256Hex;
      newDocs.push({
        id,
        type: item.type,
        userOverrodeType: Boolean(item.userOverrodeType),
        code: `PDF-${String((replaceExisting ? 0 : caseRecord.documents.length) + idx + 1).padStart(2, '0')}`,
        title: typeMeta?.label || 'Document',
        issuer: 'Uploaded PDF (Pending Extraction)',
        issuedDate: null,
        fileName: item.name,
        mimeType: 'application/pdf',
        sizeBytes: item.sizeBytes,
        extractedAmountPaise: null,
        verified: false,
        extractStatus: 'ready',
        extractionMode: null,
        extractionLabel: null,
        inMemoryOnly: true,
        summary: 'Validated PDF in browser memory; click Extract Documents to analyze.',
        evidenceRef: {
          document: item.name,
          page: null,
          sourceText: 'Pending backend extraction',
        },
      });
    });

    setExtractError('');
    setInMemoryFiles((prev) =>
      replaceExisting ? memoryAdditions : { ...prev, ...memoryAdditions }
    );
    setInMemoryFileHashes((prev) =>
      replaceExisting ? hashAdditions : { ...prev, ...hashAdditions }
    );
    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      status: prev.status === 'Draft' ? 'Documents uploaded' : prev.status,
      documents: replaceExisting ? newDocs : [...prev.documents, ...newDocs],
      ...(replaceExisting ? { extractedFields: [], payments: [], discrepancies: [] } : {}),
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: nowLocalTimestamp(),
          type: 'upload',
          description: `Staged ${newDocs.length} local PDF(s) in browser memory.`,
        },
        ...prev.timeline,
      ],
    }));
  }

  async function handleLoadDemoDocs(caseKey = 'case-b') {
    try {
      setExtractError('');
      const files = await api.fetchDemoPdfFiles(caseKey);
      handleAddFiles(
        files.map((file) => ({
          file,
          type: 'invoice',
          userOverrodeType: false,
          sizeBytes: file.size,
          mimeType: 'application/pdf',
          name: file.name,
        })),
        { replaceExisting: true }
      );
    } catch (err) {
      setExtractError(err.message || 'Could not load demo PDFs.');
    }
  }

  function handleChangeDocType(docId, nextType) {
    const typeMeta = DOCUMENT_TYPES.find((t) => t.id === nextType);
    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      documents: prev.documents.map((d) => {
        if (d.id !== docId) return d;
        // Irrelevant documents cannot be converted into payment recovery docs via dropdown override.
        if (isIrrelevantDocumentRecord(d)) return d;
        const wasUncertain = isUncertainDocumentRecord(d);
        return {
          ...d,
          type: nextType,
          userOverrodeType: true,
          title: typeMeta?.label || d.title,
          ...(wasUncertain
            ? {
                relevanceStatus: RELEVANCE_STATUSES.RELEVANT,
                extractStatus: 'needs_review',
                documentType: normalizeDocumentCategory(nextType).id,
                classification: {
                  ...(d.classification || {}),
                  document_type: normalizeDocumentCategory(nextType).id,
                  relevance_status: RELEVANCE_STATUSES.RELEVANT,
                  reason: `Manually classified as ${typeMeta?.label || nextType} by reviewer; fields require manual confirmation.`,
                },
              }
            : {}),
        };
      }),
    }));
  }

  function handleRemoveDoc(docId) {
    setInMemoryFiles((prev) => {
      const copy = { ...prev };
      delete copy[docId];
      return copy;
    });
    setInMemoryFileHashes((prev) => {
      const copy = { ...prev };
      delete copy[docId];
      return copy;
    });
    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== docId),
      extractedFields: prev.extractedFields.filter((f) => f.docId !== docId),
    }));
  }

  function handleUseSyntheticDocs() {
    setExtractError('');
    setInMemoryFiles({});
    setInMemoryFileHashes({});
    const sample = createSyntheticCaseB();
    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      poTotalPaise: sample.poTotalPaise,
      invoiceTotalPaise: sample.invoiceTotalPaise,
      deliveryTotalPaise: sample.deliveryTotalPaise,
      payments: sample.payments,
      documents: sample.documents,
      extractedFields: sample.extractedFields,
      discrepancies: sample.discrepancies,
      dueDate: prev.dueDate || sample.dueDate,
      paymentTerms: prev.paymentTerms || sample.paymentTerms,
      status: 'Documents uploaded',
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: nowLocalTimestamp(),
          type: 'synthetic',
          description: 'Loaded synthetic B2B document pack into workspace for demonstration.',
        },
        ...prev.timeline,
      ],
    }));
  }

  async function handleRunExtraction() {
    const stagedDocs = caseRecord.documents.filter((d) => Boolean(inMemoryFiles[d.id]));
    if (stagedDocs.length === 0) return;

    setExtractError('');
    setExtracting(true);
    setExtractionRunNonce((n) => n + 1);

    // Mark uploading -> extracting on staged files cleanly
    await updateCase(caseRecord.id, (prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        inMemoryFiles[d.id] ? { ...d, extractStatus: 'extracting', extractError: undefined } : d
      ),
    }));

    try {
      const fileArray = stagedDocs.map((d) => inMemoryFiles[d.id]);
      const extractedList = await api.extractDocuments(fileArray);

      await updateCase(caseRecord.id, (prev) => {
        const resultByIndex = new Map(stagedDocs.map((d, idx) => [d.id, extractedList[idx]]));
        const extractedDocIds = new Set(stagedDocs.map((d) => d.id));
        const newFields = [];

        let nextPoPaise = prev.poTotalPaise;
        let nextInvPaise = prev.invoiceTotalPaise;
        let nextDelivPaise = prev.deliveryTotalPaise;
        let nextTerms = prev.paymentTerms;
        const extractedPayments = [];

        const updatedDocs = prev.documents.map((doc) => {
          const ext = resultByIndex.get(doc.id);
          if (!ext) return doc;

          if (ext.status === 'error') {
            return {
              ...doc,
              extractStatus: 'error',
              extractError: ext.error || 'Extraction failed',
              extractionMode: null,
              extractionLabel: ext.extractionLabel || 'Error',
              verified: false,
            };
          }

          if (
            ext.relevanceStatus === RELEVANCE_STATUSES.IRRELEVANT ||
            ext.status === 'irrelevant'
          ) {
            return {
              ...doc,
              type: 'irrelevant',
              inMemoryOnly: false,
              relevanceStatus: RELEVANCE_STATUSES.IRRELEVANT,
              documentType: 'irrelevant_document',
              classification: ext.classification || null,
              supportedCategories: ext.supportedCategories || [],
              code: ext.documentCode || doc.code,
              title: ext.title || 'Irrelevant Document',
              issuer: null,
              issuedDate: null,
              extractedAmountPaise: null,
              extractedBuyerName: null,
              extractedSupplierName: null,
              extractedBuyerGstin: null,
              extractedSupplierGstin: null,
              extractedInvoiceRef: null,
              verified: false,
              extractStatus: 'irrelevant',
              extractionMode: ext.extractionMode,
              extractionLabel: ext.extractionLabel,
              summary: ext.summary || 'Document does not belong to a supported payment recovery category.',
              evidenceRef: ext.evidenceRef || doc.evidenceRef,
            };
          }

          if (
            ext.relevanceStatus === RELEVANCE_STATUSES.UNCERTAIN ||
            ext.status === 'uncertain_needs_review' ||
            ext.status === 'unreadable_needs_manual_entry'
          ) {
            for (const f of ext.fields || []) {
              newFields.push({
                ...f,
                docId: doc.id,
                status: 'needs_review',
                needsReview: true,
                confirmed: false,
                explicitlyMissing: false,
              });
            }
            return {
              ...doc,
              type: 'uncertain',
              inMemoryOnly: false,
              relevanceStatus: RELEVANCE_STATUSES.UNCERTAIN,
              documentType: ext.documentType || 'uncertain',
              classification: ext.classification || null,
              supportedCategories: ext.supportedCategories || [],
              code: ext.documentCode || doc.code,
              title: ext.title || doc.title,
              issuer: ext.issuer || doc.issuer,
              issuedDate: ext.issuedDate ?? doc.issuedDate,
              extractedAmountPaise: null,
              extractedBuyerName: null,
              extractedSupplierName: null,
              extractedBuyerGstin: null,
              extractedSupplierGstin: null,
              extractedInvoiceRef: null,
              verified: false,
              extractStatus: ext.status,
              extractionMode: ext.extractionMode,
              extractionLabel: ext.extractionLabel,
              summary: ext.summary || doc.summary,
              evidenceRef: ext.evidenceRef || doc.evidenceRef,
            };
          }

          const finalType =
            doc.userOverrodeType &&
            doc.type !== 'irrelevant' &&
            doc.type !== 'uncertain'
              ? doc.type
              : ext.mappedType || doc.type;
          const amtPaise = ext.extractedAmountPaise ?? null;

          if (finalType === 'po' && amtPaise !== null) nextPoPaise = amtPaise;
          if (finalType === 'invoice') {
            if (amtPaise !== null) nextInvPaise = amtPaise;
            if (ext.paymentTerms) nextTerms = ext.paymentTerms;
          }
          if (finalType === 'challan') {
            nextDelivPaise = amtPaise;
          }
          if (finalType === 'payment_proof' && amtPaise && amtPaise > 0) {
            extractedPayments.push({
              id: `pay-${doc.id}`,
              docId: doc.id,
              reference: ext.paymentReference || ext.documentCode || doc.code,
              date: ext.issuedDate || todayLocalISO(),
              channel: 'Extracted Payment Proof',
              origin: 'document-verified',
              sourceDoc: doc.fileName || ext.documentCode || doc.code,
              amountPaise: amtPaise,
            });
          }

          const missingDueRequired =
            finalType === 'invoice' &&
            (ext.missingRequiredChecks || []).some((m) => m.key === 'due_date');

          for (const f of ext.fields || []) {
            if (missingDueRequired && f.key === 'due_date' && !f.value) {
              newFields.push({
                ...f,
                docId: doc.id,
                status: 'needs_review',
                needsReview: true,
                confirmed: false,
                explicitlyMissing: false,
                reviewReason: 'Due date missing: needs review, never guessed.',
              });
            } else {
              newFields.push({
                ...f,
                docId: doc.id,
                explicitlyMissing: false,
              });
            }
          }

          return {
            ...doc,
            type: finalType,
            inMemoryOnly: false,
            relevanceStatus: RELEVANCE_STATUSES.RELEVANT,
            documentType: ext.documentType || null,
            classification: ext.classification || null,
            supportedCategories: ext.supportedCategories || [],
            code: ext.documentCode || doc.code,
            title: ext.title || doc.title,
            issuer: ext.issuer || doc.issuer,
            issuedDate: ext.issuedDate ?? doc.issuedDate,
            extractedAmountPaise: amtPaise,
            extractedBuyerName: ext.buyerName ?? null,
            extractedSupplierName: ext.issuer ?? null,
            extractedBuyerGstin: ext.extractedBuyerGstin ?? ext.buyerGstin ?? null,
            extractedSupplierGstin: ext.extractedSupplierGstin ?? ext.supplierGstin ?? null,
            extractedInvoiceRef: ext.documentCode ?? null,
            verified: ext.status === 'extracted',
            extractStatus: ext.status,
            extractionMode: ext.extractionMode,
            extractionLabel: ext.extractionLabel,
            summary: ext.summary || doc.summary,
            evidenceRef: ext.evidenceRef || doc.evidenceRef,
          };
        });

        const keptFields = (prev.extractedFields || []).filter(
          (f) => !extractedDocIds.has(f.docId)
        );
        const combinedFields = [...keptFields, ...newFields];
        const nextPayments =
          extractedPayments.length > 0 ? extractedPayments : prev.payments;
        const baselineEnteredDetails = prev.enteredDetails || {
          buyerName: prev.buyerName,
          supplierName: prev.supplierName,
          buyerGstin: prev.buyerGstin ?? null,
          supplierGstin: prev.supplierGstin ?? null,
          invoiceRef: prev.invoiceRef,
          invoiceAmountPaise: prev.invoiceTotalPaise,
        };
        const candidateWithDates = syncDatesFromVerifiedInvoiceFields({
          ...prev,
          enteredDetails: baselineEnteredDetails,
          caseDetailsDecisions: {},
          poTotalPaise: nextPoPaise,
          invoiceTotalPaise: nextInvPaise,
          deliveryTotalPaise: nextDelivPaise,
          paymentTerms: nextTerms,
          documents: updatedDocs,
          extractedFields: combinedFields,
        });
        const syncedDocs = updatedDocs.map((doc) => ({
          ...doc,
          verified: isDocumentVerified(doc, combinedFields, candidateWithDates),
        }));

        const allProcessedIrrelevant =
          stagedDocs.length > 0 &&
          stagedDocs.every((staged) => {
            const matched = syncedDocs.find((d) => d.id === staged.id);
            return isIrrelevantDocumentRecord(matched);
          });

        return {
          ...candidateWithDates,
          documents: syncedDocs,
          payments: nextPayments,
          activeStage: allProcessedIrrelevant ? 'upload' : 'extract',
          status: 'Under review',
          timeline: [
            {
              id: `tl-${Date.now()}`,
              timestamp: nowLocalTimestamp(),
              type: 'extract',
              description: `Processed ${stagedDocs.length} PDF(s) via /api/documents/extract (${extractedList.filter((d) => d.extractionMode === 'ai_extraction').length} AI, ${extractedList.filter((d) => d.extractionMode === 'rule_based_fallback').length} demo fallback).`,
            },
            ...prev.timeline,
          ],
        };
      });
    } catch (err) {
      setExtractError(err.message || 'Document extraction request failed.');
      await updateCase(caseRecord.id, (prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          inMemoryFiles[d.id]
            ? { ...d, extractStatus: 'error', extractError: err.message }
            : d
        ),
      }));
    } finally {
      setExtracting(false);
    }
  }

  function syncDocumentsWithFields(draftCase) {
    const syncedDates = syncDatesFromVerifiedInvoiceFields(draftCase);
    return {
      ...syncedDates,
      documents: (syncedDates.documents || []).map((doc) => ({
        ...doc,
        verified: isDocumentVerified(doc, syncedDates.extractedFields, syncedDates),
      })),
    };
  }

  function handleUpdateField(fieldId, newVal, reason = null) {
    clearUndoMissing();
    updateCase(caseRecord.id, (prev) => {
      const targetField = prev.extractedFields.find((f) => f.id === fieldId);
      const isTermsField =
        targetField?.key === 'payment_terms' ||
        (targetField?.label?.toLowerCase().includes('payment') &&
          targetField?.label?.toLowerCase().includes('term'));
      const trimmedVal = typeof newVal === 'string' ? newVal.trim() : newVal;
      const prevDisplay = targetField?.value ?? 'empty';

      const nextFields = prev.extractedFields.map((f) => {
        if (f.id !== fieldId) return f;
        const aiOriginalValue =
          f.aiOriginalValue !== undefined ? f.aiOriginalValue : f.value ?? null;
        const aiOriginalNeedsReview =
          f.aiOriginalNeedsReview !== undefined
            ? f.aiOriginalNeedsReview
            : Boolean(f.needsReview);
        const aiOriginalStatus =
          f.aiOriginalStatus !== undefined ? f.aiOriginalStatus : f.status;

        if (trimmedVal) {
          return {
            ...f,
            value: trimmedVal,
            aiOriginalValue,
            aiOriginalNeedsReview,
            aiOriginalStatus,
            editedByYou: true,
            editReason: reason || null,
            status: 'human_confirmed',
            explicitlyMissing: false,
            needsReview: false,
            confirmed: true,
            reviewReason: undefined,
          };
        }
        if (f.status === 'not_present' || f.evidenceStatus === 'not_present') {
          return {
            ...f,
            value: null,
            aiOriginalValue,
            aiOriginalNeedsReview,
            aiOriginalStatus,
            editedByYou: false,
            editReason: null,
            status: 'not_present',
            evidenceStatus: 'not_present',
            explicitlyMissing: false,
            needsReview: false,
            confirmed: false,
            reviewReason: undefined,
          };
        }
        return {
          ...f,
          value: null,
          aiOriginalValue,
          aiOriginalNeedsReview,
          aiOriginalStatus,
          editedByYou: true,
          editReason: reason || null,
          status: 'needs_review',
          explicitlyMissing: false,
          needsReview: true,
          confirmed: false,
        };
      });

      const reasonPart = reason ? ` (${reason})` : '';
      return syncDocumentsWithFields({
        ...prev,
        ...(isTermsField ? { paymentTerms: trimmedVal || null } : {}),
        extractedFields: nextFields,
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: nowLocalTimestamp(),
            type: 'edit',
            description: `Edited ${targetField?.label || fieldId}: ${prevDisplay} to ${trimmedVal || 'empty'}${reasonPart}`,
          },
          ...prev.timeline,
        ],
      });
    });
  }

  function handleRevertFieldToAi(fieldId) {
    clearUndoMissing();
    updateCase(caseRecord.id, (prev) => {
      const targetField = prev.extractedFields.find((f) => f.id === fieldId);
      if (!targetField) return prev;
      const aiVal =
        targetField.aiOriginalValue !== undefined
          ? targetField.aiOriginalValue
          : targetField.value;
      const isTermsField =
        targetField.key === 'payment_terms' ||
        (targetField.label?.toLowerCase().includes('payment') &&
          targetField.label?.toLowerCase().includes('term'));

      const nextFields = prev.extractedFields.map((f) => {
        if (f.id !== fieldId) return f;
        const origReview = Boolean(f.aiOriginalNeedsReview);
        const origStatus =
          f.aiOriginalStatus ||
          (f.evidenceStatus === 'not_present'
            ? 'not_present'
            : origReview
              ? 'needs_review'
              : 'evidence_verified');
        return {
          ...f,
          value: aiVal ?? null,
          status: origStatus,
          needsReview: origReview,
          confirmed: false,
          explicitlyMissing: false,
          editedByYou: false,
          editReason: null,
        };
      });

      return syncDocumentsWithFields({
        ...prev,
        ...(isTermsField ? { paymentTerms: aiVal || null } : {}),
        extractedFields: nextFields,
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: nowLocalTimestamp(),
            type: 'edit',
            description: `Reverted "${targetField.label}" to AI value (${aiVal || 'empty'}).`,
          },
          ...prev.timeline,
        ],
      });
    });
  }

  function handleToggleConfirmField(fieldId) {
    clearUndoMissing();
    updateCase(caseRecord.id, (prev) => {
      const nextFields = prev.extractedFields.map((f) =>
        f.id === fieldId
          ? {
              ...f,
              confirmed: !f.confirmed,
              explicitlyMissing: false,
            }
          : f
      );
      return syncDocumentsWithFields({
        ...prev,
        extractedFields: nextFields,
      });
    });
  }

  function handleBulkConfirmAndContinue() {
    clearUndoMissing();
    let advancedToReconcile = false;
    let blockedByMismatch = false;
    updateCase(caseRecord.id, (prev) => {
      if (checkCaseDetailsAgainstInvoice(prev).hasBlockingMismatch) {
        blockedByMismatch = true;
        return prev;
      }
      let confirmedNow = 0;
      const nextFields = (prev.extractedFields || []).map((f) => {
        if (
          !isNotPresentField(f) &&
          !f.needsReview &&
          !f.explicitlyMissing &&
          !f.confirmed
        ) {
          confirmedNow += 1;
          return {
            ...f,
            confirmed: true,
          };
        }
        return f;
      });
      const updated = syncDocumentsWithFields({
        ...prev,
        extractedFields: nextFields,
        ...(confirmedNow > 0
          ? {
              timeline: [
                {
                  id: `tl-${Date.now()}`,
                  timestamp: nowLocalTimestamp(),
                  type: 'confirm',
                  description: `Bulk-confirmed ${confirmedNow} evidence-verified field(s).`,
                },
                ...prev.timeline,
              ],
            }
          : {}),
      });
      const nextGate = getValidationGateState(updated);
      if (!nextGate.blocked) {
        advancedToReconcile = true;
        return {
          ...updated,
          activeStage: 'reconcile',
        };
      }
      return updated;
    });

    if (blockedByMismatch) {
      const targetEl = caseDetailsCheckRef.current;
      if (targetEl) {
        targetEl.scrollIntoView?.({
          behavior: prefersReduced ? 'auto' : 'smooth',
          block: 'start',
        });
        targetEl.focus({ preventScroll: true });
      }
      return;
    }

    if (advancedToReconcile) {
      setReconcileRunNonce((n) => n + 1);
    } else {
      focusFirstNeedsReview();
    }
  }

  function handleResolveCaseDetails(key, action, rawDocValue, note = '') {
    const ts = nowLocalTimestamp();
    updateCase(caseRecord.id, (prev) => {
      const prevEntered = prev.enteredDetails || {
        buyerName: prev.buyerName,
        supplierName: prev.supplierName,
        buyerGstin: prev.buyerGstin ?? null,
        supplierGstin: prev.supplierGstin ?? null,
        invoiceRef: prev.invoiceRef,
        invoiceAmountPaise: prev.invoiceTotalPaise,
      };
      const nextDecisions = { ...(prev.caseDetailsDecisions || {}) };

      if (action === 'confirmed_similar') {
        nextDecisions[key] = { status: 'confirmed_similar' };
        return {
          ...prev,
          caseDetailsDecisions: nextDecisions,
          timeline: [
            {
              id: `tl-${Date.now()}`,
              timestamp: ts,
              type: 'confirm',
              description: `Confirmed "${key}" similarity notice matches invoice.`,
            },
            ...(prev.timeline || []),
          ],
        };
      }

      if (action === 'use_doc') {
        nextDecisions[key] = { status: 'use_doc' };
        const nextEntered = {
          buyerName: key === 'buyerName' && rawDocValue ? rawDocValue : prevEntered.buyerName,
          supplierName:
            key === 'supplierName' && rawDocValue ? rawDocValue : prevEntered.supplierName,
          buyerGstin:
            key === 'buyerGstin' && rawDocValue
              ? String(rawDocValue).trim().toUpperCase()
              : prevEntered.buyerGstin ?? prev.buyerGstin ?? null,
          supplierGstin:
            key === 'supplierGstin' && rawDocValue
              ? String(rawDocValue).trim().toUpperCase()
              : prevEntered.supplierGstin ?? prev.supplierGstin ?? null,
          invoiceRef:
            key === 'invoiceRef' && rawDocValue
              ? String(rawDocValue).trim().toUpperCase()
              : prevEntered.invoiceRef,
          invoiceAmountPaise:
            key === 'invoiceAmountPaise' && typeof rawDocValue === 'number'
              ? rawDocValue
              : prevEntered.invoiceAmountPaise,
        };
        const nextBuyer = nextEntered.buyerName;
        const nextSupplier = nextEntered.supplierName;
        const nextBuyerGstin = nextEntered.buyerGstin ?? null;
        const nextSupplierGstin = nextEntered.supplierGstin ?? null;
        const nextRef = nextEntered.invoiceRef;
        const nextAmt =
          key === 'invoiceAmountPaise' && typeof rawDocValue === 'number'
            ? rawDocValue
            : prev.invoiceTotalPaise;

        return {
          ...prev,
          buyerName: nextBuyer,
          supplierName: nextSupplier,
          buyerGstin: nextBuyerGstin,
          supplierGstin: nextSupplierGstin,
          invoiceRef: nextRef,
          invoiceTotalPaise: nextAmt,
          title: `${nextBuyer} · ${nextRef}`,
          enteredDetails: nextEntered,
          caseDetailsDecisions: nextDecisions,
          timeline: [
            {
              id: `tl-${Date.now()}`,
              timestamp: ts,
              type: 'edit',
              description: `Updated "${key}" to match extracted invoice document value.`,
            },
            ...(prev.timeline || []),
          ],
        };
      }

      if (action === 'keep_entry') {
        nextDecisions[key] = { status: 'keep_entry', note };
        const nextEntered = { ...prevEntered };
        const nextTotalPaise =
          key === 'invoiceAmountPaise' && typeof prevEntered.invoiceAmountPaise === 'number'
            ? prevEntered.invoiceAmountPaise
            : prev.invoiceTotalPaise;
        return {
          ...prev,
          enteredDetails: nextEntered,
          invoiceTotalPaise: nextTotalPaise,
          caseDetailsDecisions: nextDecisions,
          timeline: [
            {
              id: `tl-${Date.now()}`,
              timestamp: ts,
              type: 'decision',
              description: `Kept user-entered "${key}" over invoice mismatch (${note}).`,
            },
            ...(prev.timeline || []),
          ],
        };
      }

      return prev;
    });
  }

  function handleMarkFieldMissing(fieldId) {
    clearUndoMissing();
    let snapshot = null;
    updateCase(caseRecord.id, (prev) => {
      const targetField = prev.extractedFields.find((f) => f.id === fieldId);
      if (!targetField) return prev;
      const markingNow = !targetField.explicitlyMissing;
      if (markingNow) {
        snapshot = {
          fieldId,
          fieldLabel: targetField.label || fieldId,
          previousField: { ...targetField },
          previousDueDate: prev.dueDate ?? null,
        };
      }
      const isDueDateField =
        targetField?.key === 'due_date' ||
        targetField?.label?.toLowerCase().includes('due date');
      const nextFields = prev.extractedFields.map((f) =>
        f.id === fieldId
          ? {
              ...f,
              value: null,
              confirmed: false,
              needsReview: false,
              explicitlyMissing: markingNow,
            }
          : f
      );
      return syncDocumentsWithFields({
        ...prev,
        ...(isDueDateField ? { dueDate: null } : {}),
        extractedFields: nextFields,
      });
    });

    if (snapshot) {
      setUndoMissingState(snapshot);
      undoTimerRef.current = setTimeout(() => {
        setUndoMissingState(null);
        undoTimerRef.current = null;
      }, 10000);
    }
  }

  function handleUndoMarkMissing() {
    if (!undoMissingState) return;
    const { fieldId, previousField, previousDueDate } = undoMissingState;
    clearUndoMissing();
    updateCase(caseRecord.id, (prev) => {
      const nextFields = prev.extractedFields.map((f) =>
        f.id === fieldId ? { ...previousField } : f
      );
      return syncDocumentsWithFields({
        ...prev,
        dueDate: previousDueDate,
        extractedFields: nextFields,
      });
    });
  }

  function handleStickyAction(actionState) {
    switch (actionState?.action) {
      case 'run_extraction':
        handleRunExtraction();
        break;
      case 'go_to_extract':
        handleSelectStage('extract');
        break;
      case 'go_to_upload':
        handleSelectStage('upload');
        break;
      case 'focus_case_details_check': {
        const targetEl = caseDetailsCheckRef.current;
        if (targetEl) {
          targetEl.scrollIntoView?.({
            behavior: prefersReduced ? 'auto' : 'smooth',
            block: 'start',
          });
          targetEl.focus({ preventScroll: true });
        }
        break;
      }
      case 'confirm_verified_and_continue':
        handleBulkConfirmAndContinue();
        break;
      case 'focus_first_needs_review':
        focusFirstNeedsReview();
        break;
      case 'proceed_reconcile':
        handleSelectStage('reconcile');
        break;
      case 'go_to_validate':
        handleSelectStage('validate');
        focusFirstNeedsReview();
        break;
      case 'scroll_to_decision': {
        const scrollBehavior = prefersReduced ? 'auto' : 'smooth';
        const targetEl = decisionSectionRef.current;
        if (targetEl) {
          targetEl.scrollIntoView?.({ behavior: scrollBehavior, block: 'start' });
          const firstBtn = targetEl.querySelector('button:not([disabled])');
          requestAnimationFrame(() => {
            (firstBtn || targetEl).focus({ preventScroll: true });
          });
        }
        break;
      }
      case 'proceed_review':
        handleSelectStage('review');
        break;
      case 'print_report':
        window.print();
        break;
      default:
        break;
    }
  }

  async function handleSaveDecision(discrepancyId, decision, note) {
    const ts = nowLocalTimestamp();
    return updateCase(caseRecord.id, (prev) => {
      const existing = (prev.discrepancies || []).find((d) => d.id === discrepancyId);
      const prevDecision = existing?.decision || 'pending';
      const others = (prev.discrepancies || []).filter((d) => d.id !== discrepancyId);
      const timelineDescription =
        prevDecision !== 'pending' && prevDecision !== decision
          ? `Changed discrepancy "${discrepancyId}" decision from "${prevDecision}" to "${decision}"${note ? ` (${note})` : ''}.`
          : `Discrepancy "${discrepancyId}" marked "${decision}"${note ? ` (${note})` : ''}.`;

      const nextCase = {
        ...prev,
        discrepancies: [...others, { id: discrepancyId, decision, note }],
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: ts,
            type: prevDecision !== 'pending' ? 'decision_changed' : 'decision',
            description: timelineDescription,
          },
          ...prev.timeline,
        ],
      };
      return reconcileDraftOnFinancialChange(prev, nextCase, ts);
    });
  }

  function handleSelectReminderAmount(choiceId) {
    const nextDraftText = buildReminderDraft(caseRecord, choiceId);
    const ts = nowLocalTimestamp();
    updateCase(caseRecord.id, (prev) =>
      applyDraftMutation(
        prev,
        {
          reminderAmountChoice: choiceId,
          reminderDraft: nextDraftText,
          reminderDraftEdited: false,
          reminderDraftStale: false,
        },
        ts
      )
    );
  }

  function handleUpdateDraftText(text) {
    const ts = nowLocalTimestamp();
    updateCase(caseRecord.id, (prev) =>
      applyDraftMutation(
        prev,
        {
          reminderDraft: text,
          reminderDraftEdited: true,
        },
        ts
      )
    );
  }

  function handleRegenerateDraftFromCurrent() {
    const options = getReminderAmountOptions(caseRecord);
    const validPrev = options.find(
      (o) => o.id === caseRecord.reminderAmountChoice && !o.disabled
    );
    const nextChoice = validPrev?.id || options.find((o) => !o.disabled)?.id || null;
    if (!nextChoice) return;
    const regeneratedText = buildReminderDraft(caseRecord, nextChoice);
    const ts = nowLocalTimestamp();

    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      reminderAmountChoice: nextChoice,
      reminderDraft: regeneratedText,
      reminderDraftEdited: false,
      reminderDraftStale: false,
      draftApproved: false,
      draftApprovedAt: null,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: ts,
          type: 'draft_regenerated',
          description: 'Reminder draft regenerated from current figures.',
        },
        ...(prev.timeline || []),
      ],
    }));
  }

  function handleApproveDraft() {
    if (!canApproveDraft(caseRecord)) {
      return;
    }
    const approvedAt = nowLocalTimestamp();
    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      draftApproved: true,
      draftApprovedAt: approvedAt,
      reminderDraftStale: false,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: approvedAt,
          type: 'approval',
          description: 'Reminder draft approved by you (not sent).',
        },
        ...(prev.timeline || []),
      ],
    }));
  }

  function handleRecordPayment(paymentInput) {
    const newPayment = {
      id: `pay-${Date.now()}`,
      ...paymentInput,
      origin: paymentInput.origin || 'user-recorded',
    };
    const ts = nowLocalTimestamp();
    setPaymentCountUpNonce((n) => n + 1);
    setReconcileRunNonce((n) => n + 1);
    updateCase(caseRecord.id, (prev) => {
      const nextPayments = [...prev.payments, newPayment];
      const nextCase = {
        ...prev,
        payments: nextPayments,
        // Never change status silently; suggested status updates dynamically for user Apply click.
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: ts,
            type: 'payment',
            description: `Recorded ${paymentInput.channel} credit ${paymentInput.reference} (${Math.round(paymentInput.amountPaise / 100)} INR, user-recorded)${paymentInput.note ? ` — ${paymentInput.note}` : ''}.`,
          },
          ...prev.timeline,
        ],
      };
      return reconcileDraftOnFinancialChange(prev, nextCase, ts);
    });
  }

  function handleUpdateSupplierRegistrationStatus(nextStatus) {
    const allowed = new Set([
      'not_confirmed',
      'user_confirms_registered_micro_or_small',
      'not_applicable',
    ]);
    const normalized = allowed.has(nextStatus) ? nextStatus : 'not_confirmed';
    const labelMap = {
      not_confirmed: 'Not confirmed',
      user_confirms_registered_micro_or_small: 'Confirmed registered Micro/Small enterprise',
      not_applicable: 'Not applicable',
    };

    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      supplierRegistrationStatus: normalized,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: nowLocalTimestamp(),
          type: 'status',
          description: `Updated supplier MSME / Udyam registration status: ${labelMap[normalized]}.`,
        },
        ...(prev.timeline || []),
      ],
    }));
  }

  async function handleFetchOfficialGuidance() {
    if (!caseRecord || fetchingGuidanceCaseId === caseRecord.id) return;
    const targetCaseId = caseRecord.id;
    setFetchingGuidanceCaseId(targetCaseId);
    setGuidanceProgress({
      completed: 0,
      total: 4,
      activeIndex: 1,
      label: 'Fetching 1 of 4...',
    });
    try {
      const guidancePayload = await fetchOfficialGuidance({
        onProgress: (progress) => {
          setGuidanceProgress({ ...progress, caseId: targetCaseId });
        },
      });
      const items = guidancePayload.items || [];
      const liveCount = items.filter((i) => i.status === 'live').length;
      const cachedCount = items.filter((i) => i.status === 'cached').length;
      const otherCount = items.length - liveCount - cachedCount;

      updateCase(targetCaseId, (prev) => ({
        ...prev,
        guidance: guidancePayload,
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: nowLocalTimestamp(),
            type: 'guidance',
            description: `Fetched official procedural guidance (${liveCount} live, ${cachedCount} cached, ${otherCount} unavailable/no passage).`,
          },
          ...(prev.timeline || []),
        ],
      }));
    } finally {
      setFetchingGuidanceCaseId((current) =>
        current === targetCaseId ? null : current
      );
      setGuidanceProgress(null);
    }
  }

  function handleRecordFollowUp(followUpInput) {
    const entry = {
      id: `fu-${Date.now()}`,
      ...followUpInput,
    };
    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      followUps: [entry, ...(prev.followUps || [])],
      nextFollowUpDate: followUpInput.nextFollowUpDate || prev.nextFollowUpDate,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: nowLocalTimestamp(),
          type: 'followup',
          description: `Logged ${followUpInput.channel} follow-up on ${followUpInput.date} (${followUpInput.outcome})${followUpInput.nextFollowUpDate ? ` · Next due ${followUpInput.nextFollowUpDate}` : ''}.`,
        },
        ...(prev.timeline || []),
      ],
    }));
  }

  return (
    <main className="page-container workspace-main" id="main-content">
      {migrationWarning && (
        <div className="panel panel--amber no-print" role="alert" style={{ padding: 12 }}>
          <strong>Storage Migration Notice:</strong> {migrationWarning}
        </div>
      )}

      <WorkspaceHeader
        caseRecord={caseRecord}
        devMode={devMode}
        viewMode={viewMode}
        onChangeViewMode={setUserViewMode}
        onExportJson={exportCaseJson}
      />

      <StageRail stages={stages} onSelectStage={handleSelectStage} />

      <div
        className={`workspace-split${viewMode !== 'desk' ? ' workspace-split--list' : ''}`}
      >
        {viewMode === 'desk' && (
          <div className="workspace-split__left">
            <EvidenceIntelligenceDesk
              key={caseRecord.id}
              caseRecord={caseRecord}
              selectedDocId={inspectedDocId}
              onSelectDoc={handleInspectDoc}
              onSaveDecision={handleSaveDecision}
              onChecklistAction={handleChecklistAction}
              reconcileRunNonce={reconcileRunNonce}
              prefersReduced={prefersReduced}
              isMobile={isMobile}
            />
          </div>
        )}

        <div className="workspace-split__right" ref={rightPaneRef}>
          {inspectedNode && (
            <DeskInspectorPanel
              caseRecord={caseRecord}
              selectedNode={inspectedNode}
              onClose={() => setInspectedDocId(null)}
            />
          )}

          {activeStage === 'upload' && (
            <UploadStage
              caseRecord={caseRecord}
              inMemoryFiles={inMemoryFiles}
              inMemoryFileHashes={inMemoryFileHashes}
              extracting={extracting}
              extractError={extractError}
              extractionRunNonce={extractionRunNonce}
              prefersReduced={prefersReduced}
              devMode={devMode}
              stageHeadingRef={stageHeadingRef}
              onAddFiles={handleAddFiles}
              onChangeDocType={handleChangeDocType}
              onRemoveDoc={handleRemoveDoc}
              onLoadDemoDocs={handleLoadDemoDocs}
              onUseSyntheticDocs={handleUseSyntheticDocs}
            />
          )}

          {(activeStage === 'extract' || activeStage === 'validate') && (
            <ExtractValidateStage
              stageMode={activeStage}
              caseRecord={caseRecord}
              selectedDocId={inspectedDocId}
              stageHeadingRef={stageHeadingRef}
              firstNeedsReviewRef={firstNeedsReviewRef}
              caseDetailsCheckRef={caseDetailsCheckRef}
              undoMissingState={undoMissingState}
              onUpdateField={handleUpdateField}
              onRevertFieldToAi={handleRevertFieldToAi}
              onToggleConfirmField={handleToggleConfirmField}
              onMarkFieldMissing={handleMarkFieldMissing}
              onUndoMarkMissing={handleUndoMarkMissing}
              onResolveCaseDetails={handleResolveCaseDetails}
              onChangeDocType={handleChangeDocType}
              onRemoveDoc={handleRemoveDoc}
              onGoToUpload={() => handleSelectStage('upload')}
            />
          )}

          {activeStage === 'reconcile' && (
            <ReconcileStage
              caseRecord={caseRecord}
              stageHeadingRef={stageHeadingRef}
              decisionSectionRef={decisionSectionRef}
              onSaveDecision={handleSaveDecision}
              onGoToValidate={() => handleSelectStage('validate')}
            />
          )}

          {activeStage === 'review' && (
            <ReviewStage
              caseRecord={caseRecord}
              paymentCountUpNonce={paymentCountUpNonce}
              prefersReduced={prefersReduced}
              stageHeadingRef={stageHeadingRef}
              fetchingGuidance={fetchingGuidanceCaseId === caseRecord.id}
              guidanceProgress={
                fetchingGuidanceCaseId === caseRecord.id ? guidanceProgress : null
              }
              onUpdateRegistrationStatus={handleUpdateSupplierRegistrationStatus}
              onFetchGuidance={handleFetchOfficialGuidance}
              onSelectReminderAmount={handleSelectReminderAmount}
              onUpdateDraft={handleUpdateDraftText}
              onRegenerateDraft={handleRegenerateDraftFromCurrent}
              onApproveDraft={handleApproveDraft}
              onRecordPayment={handleRecordPayment}
              onRecordFollowUp={handleRecordFollowUp}
              onUpdateFollowUpAndStatus={({
                status,
                nextFollowUpDate,
                reminderIntervalDays,
                note,
                isSuggested,
              }) =>
                updateCase(caseRecord.id, (prev) => ({
                  ...prev,
                  status,
                  statusNote: note || prev.statusNote || '',
                  nextFollowUpDate,
                  ...(Number.isFinite(Number(reminderIntervalDays))
                    ? { reminderIntervalDays: Number(reminderIntervalDays) }
                    : {}),
                  timeline: [
                    {
                      id: `tl-${Date.now()}`,
                      timestamp: nowLocalTimestamp(),
                      type: 'status',
                      description: `${isSuggested ? 'Applied suggested status' : 'Updated status'} to "${status}"${note ? ` (${note})` : ''} (next follow-up: ${nextFollowUpDate || 'Unset'}, cadence: ${reminderIntervalDays ?? prev.reminderIntervalDays}d).`,
                    },
                    ...(prev.timeline || []),
                  ],
                }))
              }
            />
          )}
        </div>
      </div>

      <StickyActionBar actionState={stickyAction} onTrigger={handleStickyAction} />
    </main>
  );
}
