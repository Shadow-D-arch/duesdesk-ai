import { describe, expect, it } from 'vitest';
import { checkCaseEvidence } from '@shared/engines/evidenceChecker.js';
import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import {
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../data/syntheticCases.js';
import { getValidationGateState } from './extractionStatus.js';
import {
  applyDraftMutation,
  buildGuidanceViewModel,
  buildPrintableReportHtml,
  buildRecoveryReportModel,
  buildReminderDraft,
  canApproveDraft,
  detectDraftAmountMismatch,
  getDiscrepancyEvidenceLines,
  getRelevantDocumentCitation,
  getReminderAmountOptions,
  GUIDANCE_PLACEHOLDER,
  reconcileDraftOnFinancialChange,
  REPORT_FOOTER,
} from './recoveryReport.js';

function enrich(c) {
  const reconciliation = reconcileCaseDocuments(c);
  const evidence = checkCaseEvidence(c, reconciliation);
  return {
    ...c,
    reconciliation,
    financials: reconciliation.financials,
    evidence,
  };
}

describe('recoveryReport — 10 sections, policies, guidance slot, reminder draft choices', () => {
  it('generates all 10 report sections, DRAFT banner, footer, and never states discrepancy was deducted', () => {
    const caseB = enrich(createSyntheticCaseB());
    const gate = getValidationGateState(caseB);
    const report = buildRecoveryReportModel(caseB, gate);

    expect(report.sections.map((s) => s.num)).toEqual([
      '01',
      '02',
      '03',
      '04',
      '05',
      '06',
      '07',
      '08',
      '09',
      '10',
    ]);
    // Case B starts with 1 needsReview field + 1 pending discrepancy => Draft: 2 items need your review
    expect(report.isDraftReport).toBe(true);
    expect(report.draftBannerText).toBe('Draft: 2 items need your review');
    expect(report.footer).toBe(REPORT_FOOTER);

    const discSection = report.sections[5];
    expect(discSection.discrepancies[0].policyLine).toBe(
      'Not deducted from the invoice balance.'
    );
    expect(JSON.stringify(report.sections)).not.toMatch(/legally owed/i);
    expect(JSON.stringify(report.sections)).not.toMatch(/discrepancy was deducted/i);
  });

  it('renders both placeholder and populated procedural guidance states without legal/MSME assumptions', () => {
    const caseA = enrich(createSyntheticCaseA());
    const unretrievedReport = buildRecoveryReportModel(caseA, getValidationGateState(caseA));
    expect(unretrievedReport.sections[7].guidanceSlot.isPlaceholder).toBe(true);
    expect(unretrievedReport.sections[7].guidanceSlot.text).toBe(GUIDANCE_PLACEHOLDER);

    const withGuidance = {
      ...caseA,
      guidance: {
        status: 'retrieved',
        sourceTitle: 'Official Samadhaan Filing Info',
        sourceUrl: 'https://samadhaan.msme.gov.in/',
        retrievedAt: '2026-12-06',
        excerpt: 'Reference informational portal summary.',
      },
    };
    const retrievedReport = buildRecoveryReportModel(
      withGuidance,
      getValidationGateState(withGuidance)
    );
    expect(retrievedReport.sections[7].guidanceSlot.isPlaceholder).toBe(false);
    expect(retrievedReport.sections[7].guidanceSlot.sourceTitle).toBe(
      'Official Samadhaan Filing Info'
    );
  });

  it('shows "Needs review: not established" on Case C missing due date (never guessed)', () => {
    const caseC = enrich(createSyntheticCaseC());
    const report = buildRecoveryReportModel(caseC, getValidationGateState(caseC));
    const invoiceInfoText = report.sections[2].paragraphs.join(' ');
    expect(invoiceInfoText).toContain('Due Date: Needs review: not established');
    expect(invoiceInfoText).toContain('Payment Terms: not established');
  });

  it('enforces Amendment 4 amount options and generates neutral draft text for chosen amount', () => {
    // Clean Case A (no discrepancy) -> only Full invoice balance shown
    const caseA = enrich(createSyntheticCaseA());
    const optsA = getReminderAmountOptions(caseA);
    expect(optsA).toHaveLength(1);
    expect(optsA[0].id).toBe('full_invoice');

    // Case C (missing delivery challan) -> Undisputed option disabled with reason
    const caseC = enrich(createSyntheticCaseC());
    const optsC = getReminderAmountOptions(caseC);
    expect(optsC).toHaveLength(2);
    expect(optsC[1].id).toBe('undisputed_delivered');
    expect(optsC[1].disabled).toBe(true);
    expect(optsC[1].disabledReason).toMatch(/delivery proof/i);

    // Case B -> both Full (₹1,50,000) and Undisputed (₹1,30,000) available
    const caseB = enrich(createSyntheticCaseB());
    const optsB = getReminderAmountOptions(caseB);
    expect(optsB[0].label).toBe('Full invoice balance ₹1,50,000');
    expect(optsB[1].label).toBe('Undisputed delivered balance ₹1,30,000');
    expect(optsB[1].disabled).toBe(false);

    // Selecting neither gives empty draft -> approval disabled cleanly in UI
    expect(buildReminderDraft(caseB, null)).toBe('');

    const fullDraft = buildReminderDraft(caseB, 'full_invoice');
    expect(fullDraft).toContain('₹1,50,000');
    expect(fullDraft).toContain('difference of ₹20,000');
    expect(fullDraft).not.toMatch(/MSME|legal|court|lawsuit|threat|deadline/i);

    const undisputedDraft = buildReminderDraft(caseB, 'undisputed_delivered');
    expect(undisputedDraft).toContain('₹1,30,000');

    // Approve button stays disabled until amount is chosen & text non-empty
    expect(canApproveDraft({ ...caseB, reminderAmountChoice: null })).toBe(false);
    expect(
      canApproveDraft({ ...caseB, reminderAmountChoice: 'full_invoice', reminderDraft: '   ' })
    ).toBe(false);
    expect(
      canApproveDraft({ ...caseB, reminderAmountChoice: 'full_invoice', reminderDraft: fullDraft })
    ).toBe(true);

    // Editing draft or changing amount invalidates approval and records timeline entry
    const approvedCase = {
      ...caseB,
      reminderAmountChoice: 'full_invoice',
      reminderDraft: fullDraft,
      draftApproved: true,
      draftApprovedAt: '2026-12-06T09:10:00+05:30',
      timeline: [],
    };
    const mutated = applyDraftMutation(
      approvedCase,
      { reminderDraft: `${fullDraft}\nP.S. Thank you.` },
      '2026-12-06T09:12:00+05:30'
    );
    expect(mutated.draftApproved).toBe(false);
    expect(mutated.draftApprovedAt).toBeNull();
    expect(mutated.timeline[0].description).toMatch(/Draft changed after approval/);
  });

  it('keeps Evidence Checklist needs-review count synced with Validate header needsReviewCount', () => {
    const caseB = enrich(createSyntheticCaseB());
    const gate = getValidationGateState(caseB);
    expect(gate.needsReviewCount).toBe(1);
    expect(gate.reviewHeaderText).toBe('1 field(s) need your review');
  });

  it('regenerates unedited draft, resets approved/edited drafts to stale with warning, and detects amount mismatch', () => {
    const rawB = createSyntheticCaseB();
    const enrichedB = enrich(rawB);
    const ts = '2026-12-06T09:26:00+05:30';
    const secondPay = {
      id: 'pay-extra-50k',
      reference: 'UTR-905500',
      date: '2026-12-06',
      channel: 'NEFT',
      origin: 'user-recorded',
      amountPaise: 5000000,
    };

    // 1. Unedited & unapproved draft auto-regenerates with new ₹1,00,000 balance
    const autoDraft = buildReminderDraft(enrichedB, 'full_invoice');
    const prevAuto = {
      ...rawB,
      reminderAmountChoice: 'full_invoice',
      reminderDraft: autoDraft,
      reminderDraftEdited: false,
      draftApproved: false,
    };
    const afterPayAuto = reconcileDraftOnFinancialChange(
      prevAuto,
      { ...prevAuto, payments: [...prevAuto.payments, secondPay] },
      ts
    );
    expect(afterPayAuto.reminderDraftStale).toBe(false);
    expect(afterPayAuto.reminderDraft).toContain('₹1,00,000');
    expect(afterPayAuto.reminderDraft).not.toContain('₹1,50,000');
    expect(afterPayAuto.timeline[0].description).toMatch(/Draft invalidated: balances changed/);

    // 2. Approved draft resets to Draft, keeps text untouched, flags stale, and warns on amount mismatch
    const prevApproved = {
      ...rawB,
      reminderAmountChoice: 'full_invoice',
      reminderDraft: autoDraft,
      reminderDraftEdited: false,
      draftApproved: true,
      draftApprovedAt: '2026-12-06T09:15:00+05:30',
    };
    const afterPayApproved = reconcileDraftOnFinancialChange(
      prevApproved,
      { ...prevApproved, payments: [...prevApproved.payments, secondPay] },
      ts
    );
    expect(afterPayApproved.draftApproved).toBe(false);
    expect(afterPayApproved.draftApprovedAt).toBeNull();
    expect(afterPayApproved.reminderDraftStale).toBe(true);
    expect(afterPayApproved.reminderDraft).toBe(autoDraft); // preserved until explicit regenerate click!
    expect(afterPayApproved.timeline[0].description).toBe('Draft invalidated: balances changed');

    const mismatchMsg = detectDraftAmountMismatch(
      afterPayApproved.reminderDraft,
      enrich(afterPayApproved)
    );
    expect(mismatchMsg).toMatch(/₹1,50,000/);
    expect(mismatchMsg).toMatch(/₹1,00,000/);

    // 3. Edited draft preserves custom wording across discrepancy decision changes
    const prevEdited = {
      ...rawB,
      reminderAmountChoice: 'undisputed_delivered',
      reminderDraft: 'Custom note requesting ₹1,30,000 settlement.',
      reminderDraftEdited: true,
      draftApproved: false,
    };
    const afterDecision = reconcileDraftOnFinancialChange(
      prevEdited,
      {
        ...prevEdited,
        discrepancies: [{ id: 'disc-delivery-shortfall', decision: 'ignore', note: 'Accepted' }],
      },
      ts
    );
    expect(afterDecision.reminderDraftStale).toBe(true);
    expect(afterDecision.reminderDraft).toBe('Custom note requesting ₹1,30,000 settlement.');
  });

  it('selects relevant discrepancy quotes (amounts & shortfall, max 4) and ignores document titles/headers', () => {
    // 1. Synthetic Case B
    const caseB = enrich(createSyntheticCaseB());
    const discB = caseB.reconciliation.discrepancies.find(
      (d) => d.id === 'disc-delivery-shortfall'
    );
    const evB = getDiscrepancyEvidenceLines(discB, caseB);
    expect(evB.citations.length).toBeGreaterThanOrEqual(2);
    expect(evB.citations.length).toBeLessThanOrEqual(4);
    const joinedB = evB.citations.join('\n');
    expect(joinedB).toContain('2,00,000.00');
    expect(joinedB).toContain('90 received');
    expect(joinedB).toMatch(/10[- ]units? short/i);

    // 2. AI-extracted multi-field pack with header/title/issuer fields positioned FIRST
    const aiPack = enrich({
      ...createSyntheticCaseB(),
      documents: [
        {
          id: 'doc-inv',
          type: 'invoice',
          code: 'INV-2026-0814',
          title: 'GST Tax Invoice',
          fileName: 'invoice.pdf',
          extractedAmountPaise: 20000000,
          verified: true,
          summary: 'Billed ₹2,00,000',
          evidenceRef: {
            document: 'invoice.pdf',
            page: 1,
            sourceText: 'Document Type: GST Tax Invoice',
          },
        },
        {
          id: 'doc-ch',
          type: 'challan',
          code: 'LR-8821',
          title: 'Delivery Challan / POD',
          fileName: 'delivery-challan.pdf',
          extractedAmountPaise: 18000000,
          verified: false,
          summary: '90 of 100 units received; 10 units short.',
          evidenceRef: {
            document: 'delivery-challan.pdf',
            page: 1,
            sourceText: 'Document Type: Delivery Challan',
          },
        },
      ],
      extractedFields: [
        {
          id: 'f-title-inv',
          docId: 'doc-inv',
          key: 'title',
          label: 'Title',
          value: 'GST TAX INVOICE — INV-2026-0814',
          needsReview: false,
          confirmed: true,
          evidenceRef: { document: 'invoice.pdf', page: 1, sourceText: 'GST TAX INVOICE — INV-2026-0814' },
        },
        {
          id: 'f-issuer-inv',
          docId: 'doc-inv',
          key: 'issuer',
          label: 'Issuer',
          value: 'Vindhya Alloy Forgings Pvt. Ltd.',
          needsReview: false,
          confirmed: true,
          evidenceRef: { document: 'invoice.pdf', page: 1, sourceText: 'Supplier: Vindhya Alloy Forgings Pvt. Ltd.' },
        },
        {
          id: 'f-amt-inv',
          docId: 'doc-inv',
          key: 'primary_amount',
          label: 'Invoice Total Amount',
          value: 'INR 2,00,000.00',
          needsReview: false,
          confirmed: true,
          evidenceRef: { document: 'invoice.pdf', page: 1, sourceText: 'Invoice Total Amount: INR 2,00,000.00' },
        },
        {
          id: 'f-title-ch',
          docId: 'doc-ch',
          key: 'document_type',
          label: 'Document Type',
          value: 'Delivery Challan',
          needsReview: false,
          confirmed: true,
          evidenceRef: { document: 'delivery-challan.pdf', page: null, sourceText: 'Document Type: Delivery Challan' },
        },
        {
          id: 'f-amt-ch',
          docId: 'doc-ch',
          key: 'challan_amount',
          label: 'Accepted Delivery Amount',
          value: 'INR 1,80,000.00',
          needsReview: true,
          reviewReason: 'Discrepancy noted in gate verification (10 units short) vs accepted amount.',
          confirmed: false,
          evidenceRef: { document: 'delivery-challan.pdf', page: 1, sourceText: 'Accepted Delivery Amount: INR 1,80,000.00' },
        },
        {
          id: 'f-remark-ch',
          docId: 'doc-ch',
          key: 'gate_remark',
          label: 'Gate Verification Note',
          value: '90 of 100 units received; 10 units short',
          needsReview: true,
          confirmed: false,
          evidenceRef: { document: 'delivery-challan.pdf', page: null, sourceText: 'Gate Verification Remark: 90 of 100 units received in good condition; 10 units short.' },
        },
      ],
    });

    const discAi = aiPack.reconciliation.discrepancies.find(
      (d) => d.id === 'disc-delivery-shortfall'
    );
    const evAi = getDiscrepancyEvidenceLines(discAi, aiPack);
    expect(evAi.citations.length).toBeLessThanOrEqual(4);
    const joinedAi = evAi.citations.join('\n');
    expect(joinedAi).toContain('Invoice Total Amount: "Invoice Total Amount: INR 2,00,000.00"');
    expect(joinedAi).toContain('Accepted Delivery Amount: "Accepted Delivery Amount: INR 1,80,000.00"');
    expect(joinedAi).toContain('Gate Verification Note: "Gate Verification Remark: 90 of 100 units received');
    expect(joinedAi).toContain('(page unknown)');
    expect(joinedAi).not.toContain('GST TAX INVOICE — INV-2026-0814');
    expect(joinedAi).not.toContain('Document Type: Delivery Challan');
    expect(joinedAi).not.toContain('Supplier: Vindhya');

    // Desk inspector primary citation also picks Invoice Total Amount instead of Document Type header
    const invPrimary = getRelevantDocumentCitation(
      aiPack.documents[0],
      aiPack.extractedFields.filter((f) => f.docId === 'doc-inv')
    );
    expect(invPrimary.fieldName).toBe('Invoice Total Amount');
    expect(invPrimary.sourceText).toContain('2,00,000.00');
  });

  it('fills report section 08 and printable HTML with multi-source guidance, local times, registration caveat, and HTML escaping', () => {
    const caseB = enrich({
      ...createSyntheticCaseB(),
      supplierRegistrationStatus: 'not_confirmed',
      guidance: {
        status: 'live',
        disclaimer: 'Informational, not legal advice',
        retrievedAt: '2026-12-06T05:00:00.000Z',
        sourceTitle: 'MSME Online Dispute Resolution (ODR) Portal',
        sourceUrl: 'https://odr.msme.gov.in/',
        excerpt: 'Buyers must settle delayed payments within 45 days. <script>alert(1)</script>',
        items: [
          {
            topicId: 'msme_odr',
            status: 'live',
            sourceTitle: 'MSME Online Dispute Resolution (ODR) Portal',
            sourceUrl: 'https://odr.msme.gov.in/',
            retrievedAt: '2026-12-06T05:00:00.000Z',
            excerpt: 'Buyers must settle delayed payments within 45 days. <script>alert(1)</script>',
          },
          {
            topicId: 'udyam_registration',
            status: 'no_relevant_passage',
            sourceTitle: 'Udyam Registration Portal',
            sourceUrl: 'https://udyamregistration.gov.in/',
            retrievedAt: '2026-12-06T05:00:00.000Z',
            excerpt: '',
          },
        ],
      },
    });

    const reportUnconfirmed = buildRecoveryReportModel(caseB, getValidationGateState(caseB));
    const sec08 = reportUnconfirmed.sections[7];
    expect(sec08.guidanceSlot.isPlaceholder).toBe(false);
    expect(sec08.guidanceSlot.registrationNotice).toContain(
      'Applies only if registration is confirmed by you'
    );
    expect(sec08.guidanceSlot.items).toHaveLength(2);
    expect(sec08.guidanceSlot.items[0].statusLabel).toBe('Live via Olostep');
    expect(sec08.guidanceSlot.items[1].statusLabel).toBe('No relevant passage');
    expect(sec08.guidanceSlot.items[1].excerpt).toBe('');

    const html = buildPrintableReportHtml(caseB, reportUnconfirmed);
    expect(html).toContain('Applies only if registration is confirmed by you');
    expect(html).toContain('https://odr.msme.gov.in/');
    expect(html).toContain('Informational, not legal advice');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    const confirmedCase = {
      ...caseB,
      supplierRegistrationStatus: 'user_confirms_registered_micro_or_small',
    };
    const slotConfirmed = buildGuidanceViewModel(confirmedCase);
    expect(slotConfirmed.registrationNotice).not.toContain(
      'Applies only if registration is confirmed by you'
    );
  });
});
