import { describe, expect, it } from 'vitest';
import { HELP_ENTRIES, HELP_GITHUB_ISSUE_URL } from '../data/helpContent.js';
import { createSyntheticCaseB, createSyntheticCaseC } from '../data/syntheticCases.js';
import {
  canMarkFieldNotInDocument,
  classifyExtractedFieldEditType,
  doesEditedValueMatchQuote,
  validateEditedFieldInput,
} from './extractedFieldEdit.js';
import { getFieldStatusMeta, getValidationGateState } from './extractionStatus.js';
import {
  buildGithubIssueUrl,
  computeNextStepGuidance,
  searchHelpEntries,
} from './helpGuide.js';
import {
  clampStageToAllowed,
  deriveConcisePendingActions,
  getFurthestAllowedStage,
  getStageProgressState,
  getStickyActionBarState,
  resolveDefaultLandingStage,
} from './workspaceActions.js';

describe('Checklist needs confirmation parity with gate and action bar', () => {
  it('never disagrees on sample Case B with handwritten-remark field or synthetic review status variants', () => {
    const sampleB = createSyntheticCaseB();
    const handwrittenField = sampleB.extractedFields.find((f) => f.id === 'syn-b-f3');
    expect(handwrittenField).toBeTruthy();
    expect(handwrittenField.evidenceRef.sourceText).toContain('Handwritten remark');

    const gate = getValidationGateState(sampleB);
    const bar = getStickyActionBarState({ ...sampleB, activeStage: 'extract' });
    expect(gate.needsReviewCount).toBe(1);
    expect(gate.reviewHeaderText).toBe('1 field(s) need your review');
    expect(bar.primaryLabel).toBe('Resolve 1 field(s) to continue');
    expect(bar.action).toBe('focus_first_needs_review');
    expect(getFieldStatusMeta(handwrittenField).label).toBe('Needs review');

    // Edge case: field carrying status='needs_review' or evidence_not_found without boolean flag
    const statusVariantCase = {
      ...sampleB,
      extractedFields: [
        {
          id: 'variant-1',
          docId: 'syn-b-challan',
          key: 'gate_remark',
          label: 'Handwritten Gate Remark',
          value: '90 units ok',
          status: 'needs_review',
          needsReview: false,
          confirmed: false,
          evidenceStatus: 'evidence_not_found',
          evidenceRef: {
            document: 'LR-8821.pdf',
            page: 1,
            sourceText: 'Handwritten remark',
          },
        },
      ],
    };
    const variantGate = getValidationGateState(statusVariantCase);
    const variantMeta = getFieldStatusMeta(statusVariantCase.extractedFields[0]);
    expect(variantMeta.label).toBe('Needs review');
    expect(variantGate.needsReviewCount).toBe(1);
    expect(variantGate.reviewHeaderText).toBe('1 field(s) need your review');
  });
});

describe('Edit validation, quote check, and "Not in document" scoping', () => {
  it('shows "Not in document" only on required fields for the document type or Needs review fields', () => {
    const requiredInvoiceTotal = {
      key: 'primary_amount',
      label: 'Invoice Total',
      value: '2,00,000',
      needsReview: false,
    };
    const optionalInvoiceDesc = {
      key: 'description',
      label: 'Line Item Description',
      value: '100 alloy housings',
      needsReview: false,
    };
    const optionalNeedingReview = {
      key: 'description',
      label: 'Line Item Description',
      value: 'unverified text',
      needsReview: true,
    };

    expect(canMarkFieldNotInDocument(requiredInvoiceTotal, 'invoice')).toBe(true);
    expect(canMarkFieldNotInDocument(optionalInvoiceDesc, 'invoice')).toBe(false);
    expect(canMarkFieldNotInDocument(optionalNeedingReview, 'invoice')).toBe(true);
  });

  it('rejects "sw" as amount, impossible dates, and short/missing reasons on amount/date/ref edits', () => {
    const amtField = {
      key: 'primary_amount',
      label: 'Invoice Total Amount',
      value: '2,00,000.00',
      evidenceRef: { sourceText: 'Invoice Total: INR 2,00,000.00' },
    };
    expect(classifyExtractedFieldEditType(amtField).kind).toBe('amount');
    expect(validateEditedFieldInput(amtField, 'sw', 'Valid reason').valid).toBe(false);
    expect(validateEditedFieldInput(amtField, '-500', 'Valid reason').valid).toBe(false);

    // Changing amount without 3-200 char reason must fail
    const missingReason = validateEditedFieldInput(amtField, '1,80,000', '');
    expect(missingReason.valid).toBe(false);
    expect(missingReason.reasonError).toBeTruthy();

    const tooShortReason = validateEditedFieldInput(amtField, '1,80,000', 'no');
    expect(tooShortReason.valid).toBe(false);
    expect(tooShortReason.reasonError).toContain('3-200');

    const validAmtEdit = validateEditedFieldInput(amtField, '1,80,000.00', 'Short receipt agreed');
    expect(validAmtEdit.valid).toBe(true);
    expect(validAmtEdit.value).toBe('1,80,000.00');
    expect(validAmtEdit.reason).toBe('Short receipt agreed');

    const dateField = { key: 'due_date', label: 'Due Date', value: '2026-11-30' };
    expect(classifyExtractedFieldEditType(dateField).kind).toBe('date');
    expect(validateEditedFieldInput(dateField, '2026-02-31', 'Corrected date').valid).toBe(false);
    expect(validateEditedFieldInput(dateField, '1999-12-31', 'Corrected date').valid).toBe(false);
    expect(validateEditedFieldInput(dateField, '2026-12-15', 'Corrected date').valid).toBe(true);

    const refField = { key: 'invoice_number', label: 'Invoice Number', value: 'INV-2026-0814' };
    expect(classifyExtractedFieldEditType(refField).kind).toBe('reference');
    expect(validateEditedFieldInput(refField, 'inv 99', 'Fixed typo').valid).toBe(false);
    expect(validateEditedFieldInput(refField, 'INV-2026-0815', 'Fixed OCR typo').valid).toBe(true);
  });

  it('detects when edited value diverges from quoted text', () => {
    expect(doesEditedValueMatchQuote('200000', 'Invoice Total Amount: INR 2,00,000.00')).toBe(
      true
    );
    expect(doesEditedValueMatchQuote('1,80,000', 'Invoice Total Amount: INR 2,00,000.00')).toBe(
      false
    );
    expect(doesEditedValueMatchQuote('INV-999', 'Invoice Number: INV-2026-0814')).toBe(false);
  });
});

describe('Built-in Help Guide search and "What should I do now?" guidance', () => {
  it('contains all 12 built-in guide entries', () => {
    expect(HELP_ENTRIES).toHaveLength(12);
  });

  it('matches required search queries to the exact built-in entries', () => {
    expect(searchHelpEntries('why is 20,000 not deducted')[0]?.id).toBe(
      'difference-not-deducted'
    );
    expect(searchHelpEntries('what is mark missing')[0]?.id).toBe('not-in-document');
    expect(searchHelpEntries('is this legal advice')[0]?.id).toBe('legal-advice');
    expect(searchHelpEntries('where is my data stored')[0]?.id).toBe('where-data-stored');
    expect(searchHelpEntries('what happens when I approve')[0]?.id).toBe('approve-draft');
    expect(searchHelpEntries('completely unrelated xyzzyx')).toEqual([]);
  });

  it('computes accurate "What should I do now?" next steps across case stages', () => {
    expect(computeNextStepGuidance(null)).toBeNull();

    const sampleB = createSyntheticCaseB();
    const emptyDocsCase = { ...sampleB, documents: [], extractedFields: [] };
    expect(computeNextStepGuidance(emptyDocsCase).stageId).toBe('upload');

    // Sample B initially has Accepted Delivery Value needing review
    const reviewNeeded = computeNextStepGuidance(sampleB);
    expect(reviewNeeded.summary).toContain('Accepted Delivery Value');
    expect(reviewNeeded.actionType).toBe('first_needs_review');

    // Confirm Accepted Delivery Value -> moves to pending discrepancy on Reconcile
    const confirmedSampleB = {
      ...sampleB,
      extractedFields: sampleB.extractedFields.map((f) => ({
        ...f,
        confirmed: true,
        needsReview: false,
      })),
    };
    const reconcileStep = computeNextStepGuidance(confirmedSampleB);
    expect(reconcileStep.stageId).toBe('reconcile');

    // Decide discrepancy -> moves to Review draft approval
    const decidedSampleB = {
      ...confirmedSampleB,
      discrepancies: (confirmedSampleB.discrepancies || []).map((d) => ({
        ...d,
        decision: 'confirm',
      })),
    };
    const reviewStep = computeNextStepGuidance(decidedSampleB);
    expect(reviewStep.stageId).toBe('review');
    expect(reviewStep.actionType).toBe('stage_review');

    // Approved draft -> Tracking guidance
    const approvedSampleB = {
      ...decidedSampleB,
      draftApproved: true,
    };
    expect(computeNextStepGuidance(approvedSampleB).actionType).toBe('stage_review_tracking');

    // Sample Case C with needs-review fields
    const sampleC = createSyntheticCaseC();
    const stepC = computeNextStepGuidance(sampleC);
    expect(stepC.stageId).toBe('extract');
    expect(stepC.summary).toContain('review');
  });

  it('resolves data-driven default landing stage for opening cases from Home', () => {
    const sampleB = createSyntheticCaseB();
    expect(resolveDefaultLandingStage({ ...sampleB, documents: [], extractedFields: [], activeStage: 'upload' })).toBe('upload');
    expect(resolveDefaultLandingStage({ ...sampleB, activeStage: 'extract' })).toBe('validate');

    const completedCase = {
      ...sampleB,
      activeStage: 'review',
      draftApproved: true,
      status: 'Closed',
      extractedFields: sampleB.extractedFields.map((f) => ({ ...f, confirmed: true, needsReview: false })),
      reconciliation: {
        discrepancies: [{ id: 'd1', decision: 'confirm' }],
      },
    };
    expect(resolveDefaultLandingStage(completedCase)).toBe('review');
  });

  it('builds a clean GitHub issue URL capped at 100 title chars with zero case data or emails', () => {
    const longQ =
      'Why is my ₹2,00,000 invoice mismatch stuck when contacting accounts@kaveri.example about INV-2026-0814 across extra long text padding that exceeds limit?';
    const urlStr = buildGithubIssueUrl(longQ, 'reconcile');
    expect(urlStr.startsWith(`${HELP_GITHUB_ISSUE_URL}?`)).toBe(true);

    const parsed = new URL(urlStr);
    const title = parsed.searchParams.get('title') || '';
    const body = parsed.searchParams.get('body') || '';

    expect(title.startsWith('DuesDesk question: ')).toBe(true);
    expect(title.length).toBeLessThanOrEqual(100);
    expect(body).toContain('Question:');
    expect(body).toContain('What I was doing (step name only):');
    expect(body).toContain('Reconcile');
    expect(body).not.toContain('accounts@kaveri.example');
    expect(body).toContain('[email removed]');
  });

  it('enforces getFurthestAllowedStage across StageRail, deep links, sample Case C, and Pending Actions links', () => {
    const sampleB = createSyntheticCaseB();
    // Sample B has 1 Needs-review field (Accepted Delivery Value) -> locked at validate
    expect(getFurthestAllowedStage(sampleB)).toBe('validate');
    expect(clampStageToAllowed('reconcile', sampleB)).toBe('validate');
    expect(clampStageToAllowed('review', sampleB)).toBe('validate');
    const railB = getStageProgressState(sampleB);
    expect(railB.find((s) => s.id === 'reconcile')?.unlocked).toBe(false);
    expect(railB.find((s) => s.id === 'review')?.unlocked).toBe(false);
    expect(railB.find((s) => s.id === 'upload')?.unlocked).toBe(true);

    // Sample Case C (missing due date & delivery proof) stays locked at validate even with ?stage=review
    const sampleC = createSyntheticCaseC();
    expect(getFurthestAllowedStage(sampleC)).toBe('validate');
    expect(clampStageToAllowed('review', { ...sampleC, activeStage: 'review' })).toBe('validate');

    // Overdue Pending Action on a case blocked at validate never links to locked Review stage
    const overdueBlockedCase = {
      ...sampleB,
      dueDate: '2026-11-30',
      reconciliation: {
        discrepancies: sampleB.discrepancies,
      },
      financials: {
        invoiceBalanceClaimedPaise: 15000000,
        discrepancyUnderReviewPaise: 2000000,
        totalPaidPaise: 5000000,
      },
    };
    const pending = deriveConcisePendingActions([overdueBlockedCase], '2026-12-06');
    expect(pending).toHaveLength(1);
    expect(pending[0].targetStage).toBe('validate');

    // Fully resolved case (fields confirmed & discrepancy decided) unlocks Review
    const fullyResolved = {
      ...sampleB,
      extractedFields: sampleB.extractedFields.map((f) => ({
        ...f,
        confirmed: true,
        needsReview: false,
      })),
      reconciliation: {
        discrepancies: [{ id: 'disc-delivery-shortfall', decision: 'confirm', variancePaise: 2000000 }],
      },
    };
    expect(getFurthestAllowedStage(fullyResolved)).toBe('review');
    expect(resolveDefaultLandingStage(fullyResolved)).toBe('review');
  });
});
