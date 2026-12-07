import { describe, expect, it } from 'vitest';
import { checkCaseEvidence } from '@shared/engines/evidenceChecker.js';
import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import { createSyntheticCaseB } from '../data/syntheticCases.js';
import {
  getDocumentRelevanceMeta,
  getValidationGateState,
  isDocumentVerified,
} from './extractionStatus.js';
import { buildRecoveryReportModel } from './recoveryReport.js';
import { getFurthestAllowedStage, getStickyActionBarState } from './workspaceActions.js';

describe('Document Relevance Integration in Engines, Gates, and Reports', () => {
  it('excludes irrelevant documents from verification, reconciliation, and stage advancement', () => {
    const caseWithMarksheet = {
      id: 'case-marksheet-only',
      buyerName: 'Kaveri Castings Pvt. Ltd.',
      supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
      invoiceRef: 'INV-2026-901',
      invoiceTotalPaise: 20000000,
      poTotalPaise: null,
      deliveryTotalPaise: null,
      dueDate: null,
      status: 'Under review',
      activeStage: 'upload',
      payments: [],
      discrepancies: [],
      extractedFields: [],
      documents: [
        {
          id: 'doc-marksheet',
          // Even if an irrelevant doc previously carried an invoice tag or verified flag, relevance gates block it
          type: 'irrelevant',
          relevanceStatus: 'irrelevant',
          documentType: 'irrelevant_document',
          extractStatus: 'irrelevant',
          fileName: 'invoice.pdf',
          code: 'DOC-01',
          title: 'Statement of Marks',
          extractedAmountPaise: 95000,
          verified: true,
          classification: {
            document_type: 'irrelevant_document',
            relevance_status: 'irrelevant',
            confidence_score: 0.94,
            reason: 'Academic marksheet unrelated to payment recovery.',
          },
        },
      ],
    };

    expect(isDocumentVerified(caseWithMarksheet.documents[0], [], caseWithMarksheet)).toBe(false);

    const recon = reconcileCaseDocuments(caseWithMarksheet);
    expect(recon.financials.invoiceTotalPaise).toBe(20000000);
    expect(recon.financials.undisputedDeliveredBalancePaise).toBeNull();

    const evidence = checkCaseEvidence(caseWithMarksheet, recon);
    expect(evidence.counts.verifiedDocs).toBe(0);
    expect(evidence.counts.rejectedDocs).toBe(1);
    expect(evidence.received).toHaveLength(0);

    const gate = getValidationGateState(caseWithMarksheet);
    expect(gate.blocked).toBe(true);
    expect(gate.noRelevantDocsExtracted).toBe(true);

    // Must not allow jumping to Reconcile or Review when only irrelevant docs exist
    expect(getFurthestAllowedStage(caseWithMarksheet)).toBe('validate');

    const meta = getDocumentRelevanceMeta(caseWithMarksheet.documents[0]);
    expect(meta.heading).toBe('DOCUMENT NOT RELEVANT');
    expect(meta.supportedCategories).toContain('Invoice');
  });

  it('flags uncertain documents for manual review and blocks reconciliation until resolved', () => {
    const base = createSyntheticCaseB();
    const uncertainDoc = {
      id: 'doc-uncertain',
      type: 'uncertain',
      relevanceStatus: 'uncertain',
      documentType: 'uncertain',
      extractStatus: 'uncertain_needs_review',
      fileName: 'internal-memo.pdf',
      code: 'MEMO-1',
      title: 'Internal Memo',
      extractedAmountPaise: 5000000,
      verified: false,
      classification: {
        document_type: 'uncertain',
        relevance_status: 'uncertain',
        confidence_score: 0.4,
        reason: 'Could not confidently confirm payment relevance.',
      },
    };
    const uncertainField = {
      id: 'ext-unc-1',
      docId: 'doc-uncertain',
      key: 'topic',
      label: 'Memo Topic',
      value: 'Ops sync',
      status: 'needs_review',
      needsReview: true,
      confirmed: false,
      evidenceStatus: 'uncertain_document',
    };

    const caseWithUncertain = {
      ...base,
      documents: [...base.documents, uncertainDoc],
      extractedFields: [...base.extractedFields, uncertainField],
    };

    expect(isDocumentVerified(uncertainDoc, caseWithUncertain.extractedFields, caseWithUncertain)).toBe(false);
    const gate = getValidationGateState(caseWithUncertain);
    expect(gate.blocked).toBe(true);
    expect(gate.uncertainCount).toBe(1);
    expect(getFurthestAllowedStage(caseWithUncertain)).toBe('validate');

    const meta = getDocumentRelevanceMeta(uncertainDoc);
    expect(meta.heading).toBe('DOCUMENT REVIEW REQUIRED');

    const bar = getStickyActionBarState({ ...caseWithUncertain, activeStage: 'extract' });
    expect(bar.action).not.toBe('proceed_reconcile');
  });

  it('keeps legitimate relevant documents, calculations, and recovery reports working cleanly even if an irrelevant file was also rejected', () => {
    const sampleB = createSyntheticCaseB();
    const rejectedDoc = {
      id: 'doc-irrel-side',
      type: 'irrelevant',
      relevanceStatus: 'irrelevant',
      documentType: 'irrelevant_document',
      extractStatus: 'irrelevant',
      fileName: 'marksheet.pdf',
      code: 'DOC-X',
      title: 'College Marksheet',
      extractedAmountPaise: 100000,
      verified: false,
    };

    const enrichedInput = {
      ...sampleB,
      documents: [...sampleB.documents, rejectedDoc],
    };
    const recon = reconcileCaseDocuments(enrichedInput);
    const evidence = checkCaseEvidence(enrichedInput, recon);
    const fullCase = {
      ...enrichedInput,
      reconciliation: recon,
      financials: recon.financials,
      evidence,
    };

    expect(recon.financials.invoiceTotalPaise).toBe(20000000);
    expect(recon.financials.totalPaidPaise).toBe(5000000);
    expect(recon.financials.invoiceBalanceClaimedPaise).toBe(15000000);
    expect(evidence.counts.rejectedDocs).toBe(1);

    const report = buildRecoveryReportModel(fullCase);
    expect(report.sections[0].paragraphs.join(' ')).toContain('2,00,000');
    expect(report.sections[4].paragraphs.join(' ')).toContain('1,50,000');
  });
});
