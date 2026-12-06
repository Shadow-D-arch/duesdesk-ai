import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DOCUMENT_TYPES } from '@shared/constants/caseStatuses.js';
import { EvidenceIntelligenceDesk } from '../components/desk-view/EvidenceIntelligenceDesk.jsx';
import { ExtractValidateStage } from '../components/workspace/ExtractValidateStage.jsx';
import { ReconcileStage } from '../components/workspace/ReconcileStage.jsx';
import { ReviewStage } from '../components/workspace/ReviewStage.jsx';
import { StageRail } from '../components/workspace/StageRail.jsx';
import { UploadStage } from '../components/workspace/UploadStage.jsx';
import { WorkspaceHeader } from '../components/workspace/WorkspaceHeader.jsx';
import { useCaseStore } from '../context/CaseStoreContext.jsx';
import { createSyntheticCaseB } from '../data/syntheticCases.js';
import { useReducedMotionAndViewport } from '../hooks/useReducedMotion.js';
import { api } from '../services/api.js';
import { fetchOfficialGuidance } from '../services/guidanceService.js';
import {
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

export function CaseWorkspacePage() {
  const { caseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { cases, loading, migrationWarning, updateCase, deleteCase, exportCaseJson } = useCaseStore();
  const { prefersReduced, isMobile, shouldDefaultToList } = useReducedMotionAndViewport();

  const caseRecord = cases.find((c) => c.id === caseId) || null;

  const [userViewMode, setUserViewMode] = useState(null);
  const [selectedDocId, setSelectedDocId] = useState(null);
  const lastCaseIdRef = useRef(null);
  const [inMemoryFiles, setInMemoryFiles] = useState({});
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [fetchingGuidanceCaseId, setFetchingGuidanceCaseId] = useState(null);
  const [guidanceProgress, setGuidanceProgress] = useState(null);
  const [reconcileRunNonce, setReconcileRunNonce] = useState(0);
  const [paymentCountUpNonce, setPaymentCountUpNonce] = useState(0);
  const [extractionRunNonce, setExtractionRunNonce] = useState(0);

  const viewMode = userViewMode ?? (shouldDefaultToList ? 'list' : 'desk');
  const activeStage = caseRecord?.activeStage || 'upload';

  const requestedStage = searchParams.get('stage');
  useEffect(() => {
    if (
      caseRecord &&
      requestedStage &&
      ['upload', 'extract', 'validate', 'reconcile', 'review'].includes(requestedStage)
    ) {
      if (caseRecord.activeStage !== requestedStage) {
        updateCase(caseRecord.id, (prev) => ({
          ...prev,
          activeStage: requestedStage,
        }));
      }
      setSearchParams({}, { replace: true });
    }
  }, [caseRecord, requestedStage, updateCase, setSearchParams]);

  useEffect(() => {
    if (!caseRecord) return;
    const switchedCase = lastCaseIdRef.current !== caseRecord.id;
    lastCaseIdRef.current = caseRecord.id;
    const isMissingGhost = String(selectedDocId || '').startsWith('missing-');
    const isRealDoc = caseRecord.documents.some((d) => d.id === selectedDocId);

    if ((switchedCase || (!isRealDoc && !isMissingGhost)) && caseRecord.documents.length > 0) {
      const flaggedOrFirst =
        caseRecord.documents.find((d) => !d.verified) || caseRecord.documents[0];
      setSelectedDocId(flaggedOrFirst.id);
    }
  }, [caseRecord, selectedDocId]);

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

  function handleSelectStage(stageId) {
    if (stageId === 'reconcile') {
      setReconcileRunNonce((n) => n + 1);
    }
    updateCase(caseRecord.id, (prev) => ({
      ...prev,
      activeStage: stageId,
    }));
  }

  function handleAddFiles(acceptedFiles, { replaceExisting = false } = {}) {
    const newDocs = [];
    const memoryAdditions = {};

    acceptedFiles.forEach((item, idx) => {
      const id = `doc-mem-${Date.now()}-${idx}`;
      const typeMeta = DOCUMENT_TYPES.find((t) => t.id === item.type);
      memoryAdditions[id] = item.file;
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
      documents: prev.documents.map((d) =>
        d.id === docId
          ? {
              ...d,
              type: nextType,
              userOverrodeType: true,
              title: typeMeta?.label || d.title,
            }
          : d
      ),
    }));
  }

  function handleRemoveDoc(docId) {
    setInMemoryFiles((prev) => {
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
        let nextDueDate = prev.dueDate;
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

          const finalType = doc.userOverrodeType ? doc.type : ext.mappedType || doc.type;
          const amtPaise = ext.extractedAmountPaise ?? null;

          if (finalType === 'po' && amtPaise !== null) nextPoPaise = amtPaise;
          if (finalType === 'invoice') {
            if (amtPaise !== null) nextInvPaise = amtPaise;
            nextDueDate = ext.dueDate ?? null;
            if (ext.paymentTerms) nextTerms = ext.paymentTerms;
          }
          if (finalType === 'challan') {
            nextDelivPaise = amtPaise;
          }
          if (finalType === 'payment_proof' && amtPaise && amtPaise > 0) {
            extractedPayments.push({
              id: `pay-${doc.id}`,
              reference: ext.paymentReference || ext.documentCode || doc.code,
              date: ext.issuedDate || todayLocalISO(),
              channel: 'Extracted Payment Proof',
              origin: 'document-verified',
              sourceDoc: doc.fileName || ext.documentCode || doc.code,
              amountPaise: amtPaise,
            });
          }

          for (const f of ext.fields || []) {
            newFields.push({
              ...f,
              docId: doc.id,
              explicitlyMissing: false,
            });
          }

          return {
            ...doc,
            type: finalType,
            code: ext.documentCode || doc.code,
            title: ext.title || doc.title,
            issuer: ext.issuer || doc.issuer,
            issuedDate: ext.issuedDate ?? doc.issuedDate,
            extractedAmountPaise: amtPaise,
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
        const candidateCase = {
          ...prev,
          poTotalPaise: nextPoPaise,
          invoiceTotalPaise: nextInvPaise,
          deliveryTotalPaise: nextDelivPaise,
          dueDate: nextDueDate,
          paymentTerms: nextTerms,
          extractedFields: combinedFields,
        };
        const syncedDocs = updatedDocs.map((doc) => ({
          ...doc,
          verified: isDocumentVerified(doc, combinedFields, candidateCase),
        }));

        return {
          ...candidateCase,
          documents: syncedDocs,
          payments: nextPayments,
          activeStage: 'extract',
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
    return {
      ...draftCase,
      documents: (draftCase.documents || []).map((doc) => ({
        ...doc,
        verified: isDocumentVerified(doc, draftCase.extractedFields, draftCase),
      })),
    };
  }

  function handleUpdateField(fieldId, newVal) {
    updateCase(caseRecord.id, (prev) => {
      const targetField = prev.extractedFields.find((f) => f.id === fieldId);
      const isDueDateField =
        targetField?.key === 'due_date' ||
        targetField?.label?.toLowerCase().includes('due date');
      const isTermsField =
        targetField?.key === 'payment_terms' ||
        targetField?.label?.toLowerCase().includes('payment') &&
          targetField?.label?.toLowerCase().includes('term');
      const trimmedVal = typeof newVal === 'string' ? newVal.trim() : newVal;

      const nextFields = prev.extractedFields.map((f) => {
        if (f.id !== fieldId) return f;
        if (trimmedVal) {
          return {
            ...f,
            value: trimmedVal,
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
          status: 'needs_review',
          explicitlyMissing: false,
          needsReview: true,
          confirmed: false,
        };
      });

      return syncDocumentsWithFields({
        ...prev,
        ...(isDueDateField ? { dueDate: trimmedVal || null } : {}),
        ...(isTermsField ? { paymentTerms: trimmedVal || null } : {}),
        extractedFields: nextFields,
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: nowLocalTimestamp(),
            type: 'edit',
            description: `Reviewer updated "${targetField?.label || fieldId}" to "${trimmedVal || 'empty'}".`,
          },
          ...prev.timeline,
        ],
      });
    });
  }

  function handleToggleConfirmField(fieldId) {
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

  function handleBulkConfirmVerified() {
    updateCase(caseRecord.id, (prev) => {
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
      if (confirmedNow === 0) return prev;
      return syncDocumentsWithFields({
        ...prev,
        extractedFields: nextFields,
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: nowLocalTimestamp(),
            type: 'confirm',
            description: `Bulk-confirmed ${confirmedNow} evidence-verified field(s).`,
          },
          ...prev.timeline,
        ],
      });
    });
  }

  function handleMarkFieldMissing(fieldId) {
    updateCase(caseRecord.id, (prev) => {
      const targetField = prev.extractedFields.find((f) => f.id === fieldId);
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
              explicitlyMissing: !f.explicitlyMissing,
            }
          : f
      );
      return syncDocumentsWithFields({
        ...prev,
        ...(isDueDateField ? { dueDate: null } : {}),
        extractedFields: nextFields,
      });
    });
  }

  function handleSaveDecision(discrepancyId, decision, note) {
    const ts = nowLocalTimestamp();
    updateCase(caseRecord.id, (prev) => {
      const others = (prev.discrepancies || []).filter((d) => d.id !== discrepancyId);
      const nextCase = {
        ...prev,
        discrepancies: [...others, { id: discrepancyId, decision, note }],
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: ts,
            type: 'decision',
            description: `Discrepancy "${discrepancyId}" marked "${decision}"${note ? ` (${note})` : ''}.`,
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

  async function handleDeleteCurrentCase() {
    await deleteCase(caseRecord.id);
    navigate('/');
  }

  return (
    <main className="page-container" id="main-content">
      {migrationWarning && (
        <div className="panel panel--amber no-print" role="alert" style={{ padding: 12 }}>
          <strong>Storage Migration Notice:</strong> {migrationWarning}
        </div>
      )}

      <WorkspaceHeader
        caseRecord={caseRecord}
        viewMode={viewMode}
        onChangeViewMode={setUserViewMode}
        onExportJson={exportCaseJson}
        onDeleteCase={handleDeleteCurrentCase}
      />

      <StageRail activeStage={activeStage} onSelectStage={handleSelectStage} />

      {viewMode === 'desk' && (
        <EvidenceIntelligenceDesk
          key={caseRecord.id}
          caseRecord={caseRecord}
          selectedDocId={selectedDocId}
          onSelectDoc={(docId) => setSelectedDocId(docId)}
          onSaveDecision={handleSaveDecision}
          onGoToValidate={() => handleSelectStage('validate')}
          reconcileRunNonce={reconcileRunNonce}
          prefersReduced={prefersReduced}
          isMobile={isMobile}
        />
      )}

      {activeStage === 'upload' && (
        <UploadStage
          caseRecord={caseRecord}
          inMemoryFiles={inMemoryFiles}
          extracting={extracting}
          extractError={extractError}
          extractionRunNonce={extractionRunNonce}
          prefersReduced={prefersReduced}
          onAddFiles={handleAddFiles}
          onChangeDocType={handleChangeDocType}
          onRemoveDoc={handleRemoveDoc}
          onLoadDemoDocs={handleLoadDemoDocs}
          onUseSyntheticDocs={handleUseSyntheticDocs}
          onRunExtraction={handleRunExtraction}
        />
      )}

      {(activeStage === 'extract' || activeStage === 'validate') && (
        <ExtractValidateStage
          stageMode={activeStage}
          caseRecord={caseRecord}
          selectedDocId={selectedDocId}
          onUpdateField={handleUpdateField}
          onToggleConfirmField={handleToggleConfirmField}
          onBulkConfirmVerified={handleBulkConfirmVerified}
          onMarkFieldMissing={handleMarkFieldMissing}
          onProceedReconcile={() => handleSelectStage('reconcile')}
        />
      )}

      {activeStage === 'reconcile' && (
        <ReconcileStage
          caseRecord={caseRecord}
          onSaveDecision={handleSaveDecision}
          onGoToValidate={() => handleSelectStage('validate')}
          onProceedReview={() => handleSelectStage('review')}
        />
      )}

      {activeStage === 'review' && (
        <ReviewStage
          caseRecord={caseRecord}
          paymentCountUpNonce={paymentCountUpNonce}
          prefersReduced={prefersReduced}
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
          onUpdateFollowUpAndStatus={({ status, nextFollowUpDate, note, isSuggested }) =>
            updateCase(caseRecord.id, (prev) => ({
              ...prev,
              status,
              statusNote: note || prev.statusNote || '',
              nextFollowUpDate,
              timeline: [
                {
                  id: `tl-${Date.now()}`,
                  timestamp: nowLocalTimestamp(),
                  type: 'status',
                  description: `${isSuggested ? 'Applied suggested status' : 'Updated status'} to "${status}"${note ? ` (${note})` : ''} (next follow-up: ${nextFollowUpDate || 'Unset'}).`,
                },
                ...(prev.timeline || []),
              ],
            }))
          }
        />
      )}
    </main>
  );
}
