import { describe, expect, it } from 'vitest';
import {
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../data/syntheticCases.js';
import {
  getDocumentVerificationSummary,
  getFieldStatusMeta,
  getValidationGateState,
  isDocumentVerified,
  isNotPresentField,
} from './extractionStatus.js';

describe('extractionStatus — labels, not_present filtering, gate, and donut consistency', () => {
  it('assigns honest status badges: Evidence verified vs Human confirmed vs Needs review vs not_present', () => {
    expect(
      getFieldStatusMeta({
        key: 'po_amount',
        label: 'PO Amount',
        value: '₹2,00,000',
        needsReview: false,
        confirmed: false,
        evidenceStatus: 'verified',
      }).label
    ).toBe('Evidence verified');

    expect(
      getFieldStatusMeta({
        key: 'po_amount',
        label: 'PO Amount',
        value: '₹2,00,000',
        needsReview: false,
        confirmed: true,
        evidenceStatus: 'verified',
      }).label
    ).toBe('Human confirmed');

    expect(
      getFieldStatusMeta({
        key: 'hallucinated_ref',
        label: 'Unverified Field',
        value: 'ABC-123',
        needsReview: true,
        confirmed: false,
        evidenceStatus: 'evidence_not_found',
      }).label
    ).toBe('Needs review');

    const notPresentField = {
      key: 'due_date',
      label: 'Due Date',
      value: null,
      status: 'not_present',
      evidenceStatus: 'not_present',
      needsReview: false,
      confirmed: false,
    };
    expect(isNotPresentField(notPresentField)).toBe(true);
    expect(getFieldStatusMeta(notPresentField).label).toBe('Not in this document');
  });

  it('excludes not_present fields from gate and counts only genuine needs-review fields', () => {
    const mockCase = {
      dueDate: '2026-11-30',
      documents: [
        { id: 'd1', type: 'po', extractStatus: 'extracted', verified: true },
        { id: 'd2', type: 'challan', extractStatus: 'needs_review', verified: false },
      ],
      extractedFields: [
        {
          id: 'f1',
          docId: 'd1',
          key: 'po_amount',
          label: 'PO Amount',
          value: '2,00,000.00',
          needsReview: false,
          confirmed: false,
          evidenceStatus: 'verified',
        },
        {
          id: 'f2',
          docId: 'd1',
          key: 'due_date',
          label: 'Due Date',
          value: null,
          status: 'not_present',
          evidenceStatus: 'not_present',
          needsReview: false,
          confirmed: false,
        },
        {
          id: 'f3',
          docId: 'd2',
          key: 'gate_remark',
          label: 'Gate Note',
          value: '90 received, 10 short',
          status: 'needs_review',
          needsReview: true,
          confirmed: false,
          evidenceStatus: 'verified',
        },
      ],
    };

    const initialGate = getValidationGateState(mockCase);
    expect(initialGate.notPresentFields).toHaveLength(1);
    expect(initialGate.needsReviewCount).toBe(1);
    expect(initialGate.awaitingConfirmCount).toBe(1);
    expect(initialGate.reviewHeaderText).toBe('1 field(s) need your review');
    expect(initialGate.blocked).toBe(true);

    // Simulate clicking "Confirm all evidence-verified fields" -> does NOT auto-confirm f3
    const afterBulk = {
      ...mockCase,
      extractedFields: mockCase.extractedFields.map((f) =>
        !isNotPresentField(f) && !f.needsReview ? { ...f, confirmed: true } : f
      ),
    };
    const midGate = getValidationGateState(afterBulk);
    expect(midGate.awaitingConfirmCount).toBe(0);
    expect(midGate.needsReviewCount).toBe(1);
    expect(midGate.blocked).toBe(true);

    // Resolve the genuine needs-review field -> not_present f2 does NOT block the gate
    const resolved = {
      ...afterBulk,
      extractedFields: afterBulk.extractedFields.map((f) =>
        f.id === 'f3' ? { ...f, confirmed: true } : f
      ),
    };
    const openGate = getValidationGateState(resolved);
    expect(openGate.needsReviewCount).toBe(0);
    expect(openGate.awaitingConfirmCount).toBe(0);
    expect(openGate.blocked).toBe(false);
  });

  it('keeps Case C missing invoice due date flagged and prevents false invoice verification', () => {
    const caseC = createSyntheticCaseC();
    const gate = getValidationGateState(caseC);
    expect(caseC.dueDate).toBeNull();
    expect(gate.missingInvoiceDueDate).toBe(true);
    expect(gate.needsReviewCount).toBe(2);

    const invDoc = caseC.documents.find((d) => d.type === 'invoice');
    expect(isDocumentVerified(invDoc, caseC.extractedFields, caseC)).toBe(false);
  });

  it('derives desk donut count and percentage consistently from document verification', () => {
    const caseA = createSyntheticCaseA();
    expect(getDocumentVerificationSummary(caseA)).toEqual({
      verifiedDocs: 3,
      totalDocs: 3,
      verifiedPct: 100,
    });

    const caseB = createSyntheticCaseB();
    // 4 of 5 staged docs are verified (challan is exception / needsReview) -> 80%
    expect(getDocumentVerificationSummary(caseB)).toEqual({
      verifiedDocs: 4,
      totalDocs: 5,
      verifiedPct: 80,
    });

    // Uploaded 4-doc pack before user confirmation (only challan has a needsReview field,
    // PO/Invoice/Payment have only evidence-verified + not_present fields -> 3 of 4 = 75%)
    const uploadedCaseB = {
      dueDate: '2026-11-30',
      documents: [
        { id: 'po', type: 'po', extractStatus: 'extracted', verified: true },
        { id: 'inv', type: 'invoice', extractStatus: 'extracted', verified: true },
        { id: 'ch', type: 'challan', extractStatus: 'needs_review', verified: false },
        { id: 'pay', type: 'payment_proof', extractStatus: 'extracted', verified: true },
      ],
      extractedFields: [
        {
          id: 'p1',
          docId: 'po',
          value: '2,00,000.00',
          needsReview: false,
          confirmed: false,
          evidenceStatus: 'verified',
        },
        {
          id: 'p2',
          docId: 'po',
          value: null,
          status: 'not_present',
          evidenceStatus: 'not_present',
          needsReview: false,
          confirmed: false,
        },
        {
          id: 'i1',
          docId: 'inv',
          value: '2,00,000.00',
          needsReview: false,
          confirmed: false,
          evidenceStatus: 'verified',
        },
        {
          id: 'c1',
          docId: 'ch',
          value: '90 of 100 units',
          needsReview: true,
          confirmed: false,
          evidenceStatus: 'verified',
        },
        {
          id: 'pay1',
          docId: 'pay',
          value: '50,000.00',
          needsReview: false,
          confirmed: false,
          evidenceStatus: 'verified',
        },
      ],
    };

    expect(getDocumentVerificationSummary(uploadedCaseB)).toEqual({
      verifiedDocs: 3,
      totalDocs: 4,
      verifiedPct: 75,
    });

    // Once user confirms challan field, 4 of 4 -> 100%
    uploadedCaseB.extractedFields = uploadedCaseB.extractedFields.map((f) =>
      f.id === 'c1' ? { ...f, confirmed: true } : f
    );
    expect(getDocumentVerificationSummary(uploadedCaseB)).toEqual({
      verifiedDocs: 4,
      totalDocs: 4,
      verifiedPct: 100,
    });
  });
});
