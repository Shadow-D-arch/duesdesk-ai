import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import { createInitialSeedCases, SYNTHETIC_CASES } from '../data/syntheticCases.js';
import {
  CASE_STORAGE_KEY,
  CURRENT_SCHEMA_VERSION,
  migrateCasesPayload,
  normalizeCaseRecordForV2,
} from '../utils/caseTracking.js';
import { nowLocalTimestamp } from '../utils/localDate.js';
import { apiClient } from './apiClient.js';
import { fetchHealthStatus } from './healthService.js';

/**
 * Upload extraction calls the live Express /api/documents/extract endpoint by default.
 * Set VITE_USE_MOCK=true only to force client-side mock extraction without a backend.
 */
export const USE_MOCK =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_USE_MOCK === 'true';

const USE_LOCAL_CASE_STORAGE = true;

export const STORAGE_KEY = CASE_STORAGE_KEY;

const memoryFallback = new Map();
let lastStorageMigrationWarning = null;

function createStorageAdapter() {
  return {
    getItem(key) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          return window.localStorage.getItem(key);
        }
      } catch {
        // Fallback cleanly when localStorage is restricted
      }
      return memoryFallback.get(key) || null;
    },
    setItem(key, value) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(key, value);
          return;
        }
      } catch {
        // Ignore storage quota / private mode failures
      }
      memoryFallback.set(key, value);
    },
  };
}

const storageAdapter = createStorageAdapter();

function loadCasesSync() {
  const raw = storageAdapter.getItem(STORAGE_KEY);
  const result = migrateCasesPayload({
    rawJson: raw,
    storage: storageAdapter,
    seedCasesFactory: createInitialSeedCases,
  });
  lastStorageMigrationWarning = result.warning || null;
  return result.cases;
}

function saveCasesSync(cases) {
  storageAdapter.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: CURRENT_SCHEMA_VERSION,
      updatedAt: nowLocalTimestamp(),
      cases: (cases || []).map(normalizeCaseRecordForV2),
    })
  );
}

export const api = {
  get useMock() {
    return USE_MOCK;
  },

  getStorageMigrationWarning() {
    return lastStorageMigrationWarning;
  },

  checkHealth({ signal, timeoutMs } = {}) {
    return fetchHealthStatus({ signal, timeoutMs });
  },

  async listCases({ signal } = {}) {
    if (!USE_LOCAL_CASE_STORAGE) {
      const { data } = await apiClient.get('/cases', { signal });
      return data.cases || [];
    }
    return loadCasesSync();
  },

  async saveAllCases(cases, { signal } = {}) {
    if (!USE_LOCAL_CASE_STORAGE) {
      const { data } = await apiClient.put('/cases', { cases }, { signal });
      return data.cases || cases;
    }
    saveCasesSync(cases);
    return cases;
  },

  async createCase(caseRecord, { signal } = {}) {
    if (!USE_LOCAL_CASE_STORAGE) {
      const { data } = await apiClient.post('/cases', caseRecord, { signal });
      return data.case;
    }
    const existing = loadCasesSync();
    const updated = [caseRecord, ...existing];
    saveCasesSync(updated);
    return caseRecord;
  },

  async updateCase(updatedCase, { signal } = {}) {
    if (!USE_LOCAL_CASE_STORAGE) {
      const { data } = await apiClient.put(`/cases/${updatedCase.id}`, updatedCase, { signal });
      return data.case;
    }
    const existing = loadCasesSync();
    const next = existing.map((c) => (c.id === updatedCase.id ? updatedCase : c));
    saveCasesSync(next);
    return updatedCase;
  },

  async deleteCase(caseId, { signal } = {}) {
    if (!USE_LOCAL_CASE_STORAGE) {
      await apiClient.delete(`/cases/${caseId}`, { signal });
      return loadCasesSync().filter((c) => c.id !== caseId);
    }
    const next = loadCasesSync().filter((c) => c.id !== caseId);
    saveCasesSync(next);
    return next;
  },

  async loadSyntheticCase(key, { signal } = {}) {
    const factory = SYNTHETIC_CASES[key];
    if (!factory) {
      throw new Error(`Unknown synthetic case key: ${key}`);
    }
    const fresh = normalizeCaseRecordForV2(factory());
    if (!USE_LOCAL_CASE_STORAGE) {
      const { data } = await apiClient.post('/cases', fresh, { signal });
      return data.case;
    }
    const existing = loadCasesSync();
    const withoutSameId = existing.filter((c) => c.id !== fresh.id);
    const next = [fresh, ...withoutSameId];
    saveCasesSync(next);
    return next;
  },

  async fetchDemoPdfFiles(caseKey = 'case-b') {
    const manifest =
      caseKey === 'case-c'
        ? ['invoice.pdf']
        : ['purchase-order.pdf', 'invoice.pdf', 'delivery-challan.pdf', 'payment-proof.pdf'];

    const loaded = [];
    for (const fileName of manifest) {
      const res = await fetch(`/api/demo-documents/${encodeURIComponent(caseKey)}/${encodeURIComponent(fileName)}`);
      if (!res.ok) {
        throw new Error(`Could not load demo PDF "${fileName}" (HTTP ${res.status}). Run npm run demo:pdfs on server first.`);
      }
      const blob = await res.blob();
      loaded.push(new File([blob], fileName, { type: 'application/pdf' }));
    }
    return loaded;
  },

  async extractDocuments(files, { signal } = {}) {
    if (USE_MOCK) {
      throw new Error('Mock extraction requested while real PDF upload pipeline is required.');
    }
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    const { data } = await apiClient.post('/documents/extract', formData, {
      signal,
      timeoutMs: 120000,
    });
    return data.documents || [];
  },

  /**
   * Simulates Phase 2 extraction output for uploaded in-memory documents without retaining files.
   */
  runMockExtractionForCase(caseRecord) {
    const docs = caseRecord.documents || [];
    if (docs.length === 0) return caseRecord;

    const existingFieldDocIds = new Set((caseRecord.extractedFields || []).map((f) => f.docId));
    const additions = [];
    for (const doc of docs) {
      if (!existingFieldDocIds.has(doc.id)) {
        additions.push({
          id: `ext-${doc.id}-amt`,
          docId: doc.id,
          label: `${doc.title} Total`,
          value: doc.extractedAmountPaise !== null ? `₹${Math.round(doc.extractedAmountPaise / 100)}` : 'Non-monetary',
          confidence: doc.verified ? 'high' : 'low',
          needsReview: !doc.verified,
          reviewReason: doc.verified ? undefined : 'In-memory file requires human verification of amounts.',
          confirmed: false,
          evidenceStatus: doc.verified ? 'verified' : 'evidence_not_found',
          evidenceRef: doc.evidenceRef || {
            document: doc.fileName || doc.code,
            page: 1,
            sourceText: 'Simulated extraction pass from staged in-memory upload.',
          },
        });
      }
    }

    const updated = {
      ...caseRecord,
      extractedFields: [...(caseRecord.extractedFields || []), ...additions],
      activeStage: 'extract',
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: nowLocalTimestamp(),
          type: 'extract',
          description: `Simulated extraction completed across ${docs.length} staged document(s).`,
        },
        ...(caseRecord.timeline || []),
      ],
    };
    const recon = reconcileCaseDocuments(updated);
    return {
      ...updated,
      discrepancies: recon.discrepancies.map(({ id, decision, note }) => ({ id, decision, note })),
    };
  },
};
