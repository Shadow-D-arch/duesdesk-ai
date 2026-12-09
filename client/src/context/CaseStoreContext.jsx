import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { checkCaseEvidence } from '@shared/engines/evidenceChecker.js';
import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import { CreateCaseInputSchema } from '../schemas/index.js';
import { api } from '../services/api.js';
import { nowLocalTimestamp, todayLocalISO } from '../utils/localDate.js';
import { normalizeCaseRecordForV2 } from '../utils/caseTracking.js';
import { persistSnapshotWithRollback } from '../utils/discrepancyDecision.js';

const CaseStoreContext = createContext(null);

function enrichCase(caseRecord) {
  const reconciliation = reconcileCaseDocuments(caseRecord);
  const evidence = checkCaseEvidence(caseRecord, reconciliation);
  return {
    ...caseRecord,
    reconciliation,
    financials: reconciliation.financials,
    evidence,
  };
}

export function CaseStoreProvider({ children }) {
  const [rawCases, setRawCases] = useState([]);
  const rawCasesRef = useRef([]);
  const [loading, setLoading] = useState(true);
  const [migrationWarning, setMigrationWarning] = useState(null);

  useEffect(() => {
    let active = true;
    api.listCases().then((loaded) => {
      if (active) {
        rawCasesRef.current = loaded;
        setRawCases(loaded);
        setMigrationWarning(api.getStorageMigrationWarning?.() || null);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const cases = useMemo(() => rawCases.map(enrichCase), [rawCases]);

  const persist = useCallback(async (nextList) => {
    rawCasesRef.current = nextList;
    setRawCases(nextList);
    await api.saveAllCases(nextList);
  }, []);

  const createCase = useCallback(async (input) => {
    const validated = CreateCaseInputSchema.parse(input);
    const newId = `case-${Date.now().toString(36)}`;
    const nowIso = nowLocalTimestamp();
    const createdDate = todayLocalISO();
    const record = normalizeCaseRecordForV2({
      id: newId,
      syntheticTag: null,
      title: `${validated.buyerName} · ${validated.invoiceRef}`,
      buyerName: validated.buyerName,
      buyerEmail: validated.buyerEmail || null,
      buyerGstin: validated.buyerGstin || null,
      buyerContactName: validated.buyerContactName || null,
      buyerAddress: validated.buyerAddress || null,
      supplierName: validated.supplierName,
      supplierGstin: validated.supplierGstin || null,
      supplierContactName: validated.supplierContactName || null,
      supplierAddress: validated.supplierAddress || null,
      invoiceRef: validated.invoiceRef,
      poRef: validated.poRef || null,
      challanRef: validated.challanRef || null,
      invoiceDate: validated.invoiceDate || null,
      dueDate: validated.dueDate || null,
      createdAt: createdDate,
      enteredDetails: {
        buyerName: validated.buyerName,
        supplierName: validated.supplierName,
        buyerGstin: validated.buyerGstin || null,
        supplierGstin: validated.supplierGstin || null,
        invoiceRef: validated.invoiceRef,
        poRef: validated.poRef || null,
        challanRef: validated.challanRef || null,
        buyerContactName: validated.buyerContactName || null,
        supplierContactName: validated.supplierContactName || null,
        buyerAddress: validated.buyerAddress || null,
        supplierAddress: validated.supplierAddress || null,
        invoiceAmountPaise: validated.invoiceAmountPaise,
      },
      caseDetailsDecisions: {},
      paymentTerms: validated.dueDate ? 'Due date explicitly provided by supplier' : null,
      reminderIntervalDays: Number.isFinite(Number(validated.reminderIntervalDays))
        ? Number(validated.reminderIntervalDays)
        : 7,
      nextFollowUpDate: validated.dueDate || null,
      status: 'Draft',
      activeStage: 'upload',
      poTotalPaise: null,
      invoiceTotalPaise: validated.invoiceAmountPaise,
      deliveryTotalPaise: null,
      documents: [],
      extractedFields: [],
      payments: [],
      discrepancies: [],
      followUps: [],
      guidance: null,
      reminderAmountChoice: null,
      reminderDraft: '',
      draftApproved: false,
      draftApprovedAt: null,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: nowIso,
          type: 'created',
          description: `Case initialized for ${validated.invoiceRef} (no documents uploaded yet).`,
        },
      ],
    });
    const nextList = [record, ...rawCasesRef.current];
    await persist(nextList);
    return enrichCase(record);
  }, [persist]);

  const updateCase = useCallback(async (caseId, updater) => {
    const prevSnapshot = rawCasesRef.current;
    let updatedRaw = null;
    const nextSnapshot = prevSnapshot.map((item) => {
      if (item.id !== caseId) return item;
      updatedRaw = typeof updater === 'function' ? updater(item) : { ...item, ...updater };
      return updatedRaw;
    });
    await persistSnapshotWithRollback({
      prevSnapshot,
      nextSnapshot,
      applySnapshot: (snapshot) => {
        rawCasesRef.current = snapshot;
        setRawCases(snapshot);
      },
      persistFn: (snapshot) => api.saveAllCases(snapshot),
    });
    return updatedRaw ? enrichCase(updatedRaw) : null;
  }, []);

  const deleteCase = useCallback(async (caseId) => {
    const nextList = await api.deleteCase(caseId);
    rawCasesRef.current = nextList;
    setRawCases(nextList);
  }, []);

  const loadSyntheticCase = useCallback(async (key) => {
    const nextList = await api.loadSyntheticCase(key);
    rawCasesRef.current = nextList;
    setRawCases(nextList);
    const idMap = { A: 'case-syn-a', B: 'case-syn-b', C: 'case-syn-c' };
    return idMap[key];
  }, []);

  const exportCaseJson = useCallback((caseRecord) => {
    const payload = JSON.stringify(caseRecord, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${caseRecord.id}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const value = useMemo(
    () => ({
      cases,
      loading,
      migrationWarning,
      createCase,
      updateCase,
      deleteCase,
      loadSyntheticCase,
      exportCaseJson,
    }),
    [cases, loading, migrationWarning, createCase, updateCase, deleteCase, loadSyntheticCase, exportCaseJson]
  );

  return <CaseStoreContext.Provider value={value}>{children}</CaseStoreContext.Provider>;
}

export function useCaseStore() {
  const ctx = useContext(CaseStoreContext);
  if (!ctx) {
    throw new Error('useCaseStore must be used inside CaseStoreProvider');
  }
  return ctx;
}
