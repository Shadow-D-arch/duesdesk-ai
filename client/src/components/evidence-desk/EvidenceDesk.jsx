import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EVIDENCE_DOCUMENTS,
  EVIDENCE_RELATIONSHIPS,
  PROCESSING_STAGES,
  computeReconciliation,
} from '../../data/evidenceCaseData.js';
import { ApprovalPanel } from './ApprovalPanel.jsx';
import { EvidenceBoard } from './EvidenceBoard.jsx';
import { EvidenceInspector } from './EvidenceInspector.jsx';
import { ProcessingSequence } from './ProcessingSequence.jsx';
import { ReconciliationPanel } from './ReconciliationPanel.jsx';

export function EvidenceDesk({
  searchQuery,
  reconciliation,
  extraSimulatedPaymentPaise,
  onToggleSimulatedPayment,
}) {
  const [selectedDocId, setSelectedDocId] = useState('delivery');
  const [selectedRelId, setSelectedRelId] = useState('invoice-to-delivery');
  const [activeStageIdx, setActiveStageIdx] = useState(4);
  const [isScanning, setIsScanning] = useState(false);
  const [resolutionStrategy, setResolutionStrategy] = useState('undisputed');
  const [humanApproved, setHumanApproved] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const scanTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current) {
        clearInterval(scanTimerRef.current);
      }
    };
  }, []);

  const matchedDocIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const set = new Set();
    for (const doc of EVIDENCE_DOCUMENTS) {
      const haystack = `${doc.code} ${doc.category} ${doc.issuer} ${doc.statusLabel} ${doc.searchTokens}`.toLowerCase();
      if (haystack.includes(q)) {
        set.add(doc.id);
      }
    }
    return set;
  }, [searchQuery]);

  function handleSelectDoc(docId) {
    setSelectedDocId(docId);
    const matchingRel = EVIDENCE_RELATIONSHIPS.find(
      (r) => r.fromId === docId || r.toId === docId
    );
    if (matchingRel) {
      setSelectedRelId(matchingRel.id);
    }
  }

  function handleSelectRelationship(relId) {
    setSelectedRelId(relId);
    const rel = EVIDENCE_RELATIONSHIPS.find((r) => r.id === relId);
    if (rel && selectedDocId !== rel.fromId && selectedDocId !== rel.toId) {
      setSelectedDocId(rel.toId);
    }
  }

  function handleSelectStage(idx) {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
      setIsScanning(false);
    }
    setActiveStageIdx(idx);
    const stage = PROCESSING_STAGES[idx];
    if (stage?.id === 'review') {
      setSelectedDocId('delivery');
      setSelectedRelId('invoice-to-delivery');
    } else if (stage?.id === 'reconcile') {
      setSelectedDocId('invoice');
      setSelectedRelId('payment-to-invoice');
    }
  }

  function handleReplayScan() {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setActiveStageIdx(PROCESSING_STAGES.length - 1);
      setIsScanning(false);
      return;
    }

    setIsScanning(true);
    let current = 0;
    setActiveStageIdx(0);
    scanTimerRef.current = setInterval(() => {
      current += 1;
      if (current >= PROCESSING_STAGES.length - 1) {
        clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
        setActiveStageIdx(PROCESSING_STAGES.length - 1);
        setIsScanning(false);
      } else {
        setActiveStageIdx(current);
      }
    }, 380);
  }

  function handleInspectDiscrepancy() {
    setSelectedDocId('delivery');
    setSelectedRelId('invoice-to-delivery');
    setActiveStageIdx(4);
  }

  const effectiveReconciliation =
    reconciliation || computeReconciliation({ extraSimulatedPaymentPaise });

  return (
    <main className="desk-main" id="main-content">
      <ProcessingSequence
        activeStageIdx={activeStageIdx}
        isScanning={isScanning}
        onSelectStage={handleSelectStage}
        onReplayScan={handleReplayScan}
      />

      <div className="workspace-grid">
        <EvidenceBoard
          selectedDocId={selectedDocId}
          selectedRelId={selectedRelId}
          searchQuery={searchQuery}
          matchedDocIds={matchedDocIds}
          onSelectDoc={handleSelectDoc}
          onSelectRelationship={handleSelectRelationship}
        />

        <aside className="workspace-rail" aria-label="Verification, Ledger, and Human Review">
          <EvidenceInspector
            selectedDocId={selectedDocId}
            selectedRelId={selectedRelId}
            onSelectRelationship={handleSelectRelationship}
            onSelectDoc={handleSelectDoc}
          />

          <ReconciliationPanel
            reconciliation={effectiveReconciliation}
            extraSimulatedPaymentPaise={extraSimulatedPaymentPaise}
            onToggleSimulatedPayment={onToggleSimulatedPayment}
          />

          <ApprovalPanel
            reconciliation={effectiveReconciliation}
            resolutionStrategy={resolutionStrategy}
            humanApproved={humanApproved}
            reminderOpen={reminderOpen}
            onChangeStrategy={setResolutionStrategy}
            onToggleApproved={(checked) => {
              setHumanApproved(checked);
              if (!checked) setReminderOpen(false);
            }}
            onToggleReminder={() => setReminderOpen((prev) => !prev)}
            onInspectDiscrepancy={handleInspectDiscrepancy}
          />
        </aside>
      </div>
    </main>
  );
}
