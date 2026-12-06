import { describe, expect, it } from 'vitest';
import { checkCaseEvidence } from '@shared/engines/evidenceChecker.js';
import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import {
  arePartyNamesSame,
  findDuplicateCase,
  hasPdfHeaderBytes,
  isSafeOfficialGuidanceUrl,
  MAX_RUPEES_AMOUNT_PAISE,
  normalizePartyName,
  sanitizeDisplayFileName,
  validateCalendarDate,
  validateExtractedFieldByType,
  validateInvoiceRef,
  validateOptionalEmail,
  validatePartyName,
  validateRupeeAmountInput,
} from '@shared/schemas/inputValidation.js';
import {
  createInitialSeedCases,
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../data/syntheticCases.js';
import { CreateCaseInputSchema } from '../schemas/index.js';
import {
  CASE_STORAGE_KEY,
  CURRENT_SCHEMA_VERSION,
  deriveSuggestedStatus,
  migrateCasesPayload,
  validateFollowUpInput,
  validatePaymentInput,
} from './caseTracking.js';
import { getValidationGateState } from './extractionStatus.js';
import { formatTimestampLocal } from './localDate.js';
import {
  buildPrintableReportHtml,
  buildRecoveryReportModel,
  escapeHtml,
} from './recoveryReport.js';
import {
  checkCaseDetailsAgainstInvoice,
  deriveConcisePendingActions,
  findCaseFormatWarnings,
  getStageProgressState,
  getStickyActionBarState,
} from './workspaceActions.js';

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

function makeMemoryStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, v),
  };
}

describe('Shared input validation, Case details check, Date rules & Security hardening', () => {
  it('validates Buyer/Supplier names (incl. Indic scripts), normalizes legal suffixes, and rejects same normalized parties', () => {
    expect(validatePartyName('Kaveri Precision Castings Pvt. Ltd.', 'Buyer').valid).toBe(true);
    expect(validatePartyName('श्री गणेश इंजीनियरिंग वर्क्स प्रा. लि.', 'Supplier').valid).toBe(true);
    expect(validatePartyName('A', 'Buyer').valid).toBe(false);
    expect(validatePartyName('123456', 'Buyer').valid).toBe(false); // < 2 letters
    expect(validatePartyName('Acme\u200B Ltd', 'Buyer').valid).toBe(false); // zero-width char
    expect(validatePartyName('Acme\u202ELtd', 'Buyer').valid).toBe(false); // bidi override
    expect(validatePartyName('Acme\x07Ltd', 'Buyer').valid).toBe(false); // control char
    expect(validatePartyName('Acme <script>', 'Buyer').valid).toBe(false); // disallowed chars

    expect(normalizePartyName('Kaveri Precision Castings Pvt. Ltd.')).toBe('kaveri precision castings');
    expect(normalizePartyName('Kaveri Precision Castings Private Limited')).toBe('kaveri precision castings');
    expect(arePartyNamesSame('Acme Ltd.', 'ACME PRIVATE LIMITED')).toBe(true);

    const samePartySchema = CreateCaseInputSchema.safeParse({
      buyerName: 'Acme Precision Pvt. Ltd.',
      supplierName: 'ACME Precision Limited',
      invoiceRef: 'INV-2026-001',
      invoiceAmountPaise: 500000,
    });
    expect(samePartySchema.success).toBe(false);
  });

  it('validates invoice references, rupee amounts strictly (<= ₹100 crore), optional email & duplicate detection', () => {
    expect(validateInvoiceRef('inv-2026/01_a')).toEqual({
      valid: true,
      value: 'INV-2026/01_A',
      error: null,
    });
    expect(validateInvoiceRef('AB').valid).toBe(false);
    expect(validateInvoiceRef('INV 2026').valid).toBe(false);
    expect(validateInvoiceRef('INV$2026').valid).toBe(false);

    // Valid rupee inputs
    expect(validateRupeeAmountInput('200000').paise).toBe(20000000);
    expect(validateRupeeAmountInput('2,00,000.00').paise).toBe(20000000);
    expect(validateRupeeAmountInput('200,000').paise).toBe(20000000);
    expect(validateRupeeAmountInput('₹ 2,00,000.50').paise).toBe(20000050);
    expect(validateRupeeAmountInput('Rs. 1500').paise).toBe(150000);
    expect(validateRupeeAmountInput('INR 1000000000').paise).toBe(MAX_RUPEES_AMOUNT_PAISE);

    // Rejected ambiguous/invalid rupee inputs
    expect(validateRupeeAmountInput('0').valid).toBe(false);
    expect(validateRupeeAmountInput('-500').valid).toBe(false);
    expect(validateRupeeAmountInput('1e5').valid).toBe(false);
    expect(validateRupeeAmountInput('100.123').valid).toBe(false);
    expect(validateRupeeAmountInput('1,,000').valid).toBe(false);
    expect(validateRupeeAmountInput('2000abc').valid).toBe(false);
    expect(validateRupeeAmountInput('10.20.30').valid).toBe(false);
    expect(validateRupeeAmountInput('1000000001').valid).toBe(false); // > ₹100 crore

    expect(validateOptionalEmail('').valid).toBe(true);
    expect(validateOptionalEmail('ap buyer@co.in').valid).toBe(false);
    expect(validateOptionalEmail(`${'a'.repeat(250)}@b.co`).valid).toBe(false);
    expect(validateOptionalEmail('accounts@buyer.co.in').valid).toBe(true);

    const existing = [createSyntheticCaseB()];
    expect(
      findDuplicateCase(existing, {
        buyerName: 'Kaveri Precision Castings Private Limited',
        supplierName: 'Vindhya Alloy Forgings',
        invoiceRef: 'inv-2026-0814',
      })?.id
    ).toBe('case-syn-b');
  });

  it('enforces calendar dates (2000-2100), payment date vs invoice date, follow-up ranges, typed field edits, and corrupt-date resilience', () => {
    expect(validateCalendarDate('2024-02-29').valid).toBe(true);
    expect(validateCalendarDate('2026-02-31').valid).toBe(false);
    expect(validateCalendarDate('1999-12-31').valid).toBe(false);
    expect(validateCalendarDate('2101-01-01').valid).toBe(false);

    expect(
      validateExtractedFieldByType({ key: 'due_date', label: 'Invoice Due Date' }, '2026-02-31').valid
    ).toBe(false);
    expect(
      validateExtractedFieldByType({ key: 'due_date', label: 'Invoice Due Date' }, '1999-05-01').valid
    ).toBe(false);
    expect(
      validateExtractedFieldByType({ key: 'primary_amount', label: 'Invoice Total' }, '1e6').valid
    ).toBe(false);

    const caseB = enrich({ ...createSyntheticCaseB(), createdAt: '2026-11-05' });

    // 1999 and future payment dates rejected
    expect(
      validatePaymentInput(
        { reference: 'UTR-100', amount: '5000', date: '1999-12-31', channel: 'NEFT' },
        caseB,
        '2026-12-06'
      ).valid
    ).toBe(false);
    expect(
      validatePaymentInput(
        { reference: 'UTR-100', amount: '5000', date: '2026-12-07', channel: 'NEFT' },
        caseB,
        '2026-12-06'
      ).valid
    ).toBe(false);

    // Earlier than invoiceDate triggers earlyDateWarning cleanly
    const earlyPay = validatePaymentInput(
      { reference: 'UTR-ADV', amount: '5000', date: '2026-11-01', channel: 'NEFT' },
      caseB,
      '2026-12-06'
    );
    expect(earlyPay.valid).toBe(true);
    expect(earlyPay.earlyDateWarning).toMatch(/earlier than the invoice date/i);

    // Follow-up dates: reject 1999, > 365 days ahead, or next < follow-up date
    expect(
      validateFollowUpInput(
        { date: '1999-01-01', nextFollowUpDate: '2026-12-10', channel: 'call', outcome: 'Called' },
        caseB,
        '2026-12-06'
      ).valid
    ).toBe(false);
    expect(
      validateFollowUpInput(
        { date: '2026-12-05', nextFollowUpDate: '2026-12-04', channel: 'call', outcome: 'Called' },
        caseB,
        '2026-12-06'
      ).valid
    ).toBe(false);
    expect(
      validateFollowUpInput(
        { date: '2026-12-05', nextFollowUpDate: '2028-01-01', channel: 'call', outcome: 'Called' },
        caseB,
        '2026-12-06'
      ).valid
    ).toBe(false);
    expect(
      validateFollowUpInput(
        { date: '2026-12-05', nextFollowUpDate: '2026-12-12', channel: 'call', outcome: 'a'.repeat(501) },
        caseB,
        '2026-12-06'
      ).valid
    ).toBe(false);
    expect(
      validateFollowUpInput(
        { date: '2026-12-05', nextFollowUpDate: '2026-12-12', channel: 'call', outcome: 'Spoke\x07 with AP' },
        caseB,
        '2026-12-06'
      ).followUp.outcome
    ).toBe('Spoke with AP');

    // Corrupt stored dates never crash the app
    const corruptDateCase = enrich({
      ...createSyntheticCaseB(),
      dueDate: 'not-a-real-date',
      nextFollowUpDate: '1999-99-99',
      timeline: [{ id: 't1', timestamp: 'invalid-ts', type: 'note', description: 'test' }],
    });
    expect(() => deriveSuggestedStatus(corruptDateCase, '2026-12-06')).not.toThrow();
    expect(() => deriveConcisePendingActions([corruptDateCase], '2026-12-06')).not.toThrow();
    expect(formatTimestampLocal('invalid-ts')).toBe('invalid-ts');
  });

  it('runs Case details check only on uploaded/extracted non-synthetic cases, handles suffix tolerance, and blocks clear mismatches until resolved', () => {
    // 1. Sample Case B (syntheticTag) -> check skipped
    const sampleB = enrich(createSyntheticCaseB());
    expect(checkCaseDetailsAgainstInvoice(sampleB).applicable).toBe(false);

    // 2. Demo PDFs vs "Kaveri Precision Castings Pvt. Ltd." -> green match
    const demoMatched = enrich({
      ...sampleB,
      id: 'case-real-demo',
      syntheticTag: null,
      activeStage: 'extract',
      enteredDetails: {
        buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
        supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
        invoiceRef: 'INV-2026-0814',
        invoiceAmountPaise: 20000000,
      },
      documents: [
        {
          id: 'doc-inv',
          type: 'invoice',
          code: 'INV-2026-0814',
          title: 'GST Tax Invoice',
          fileName: 'invoice.pdf',
          inMemoryOnly: false,
          extractStatus: 'extracted',
          extractedBuyerName: 'Kaveri Precision Castings Pvt. Ltd.',
          extractedSupplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
          extractedInvoiceRef: 'INV-2026-0814',
          extractedAmountPaise: 20000000,
        },
      ],
      extractedFields: [
        { id: 'f1', docId: 'doc-inv', label: 'Invoice Total', value: '₹2,00,000', needsReview: false, confirmed: false, evidenceStatus: 'verified' },
      ],
    });
    const matchRes = checkCaseDetailsAgainstInvoice(demoMatched);
    expect(matchRes.applicable).toBe(true);
    expect(matchRes.hasBlockingMismatch).toBe(false);
    expect(matchRes.rows.every((r) => r.status === 'match')).toBe(true);

    // 3. Suffix-only difference ("Private Limited" vs "Pvt. Ltd.") -> still green match
    const suffixDiff = enrich({
      ...demoMatched,
      enteredDetails: {
        ...demoMatched.enteredDetails,
        buyerName: 'Kaveri Precision Castings Private Limited',
      },
    });
    expect(
      checkCaseDetailsAgainstInvoice(suffixDiff).rows.find((r) => r.key === 'buyerName').status
    ).toBe('match');

    // 4. Partial overlap -> "probably_same" non-blocking
    const partialOverlap = enrich({
      ...demoMatched,
      enteredDetails: {
        ...demoMatched.enteredDetails,
        buyerName: 'Kaveri Precision',
      },
    });
    const partialCheck = checkCaseDetailsAgainstInvoice(partialOverlap);
    expect(partialCheck.rows.find((r) => r.key === 'buyerName').status).toBe('probably_same');
    expect(partialCheck.hasBlockingMismatch).toBe(false);

    // 5. Real mismatch blocks Confirm & continue, resolvable both ways ("use_doc" and "keep_entry")
    const mismatched = enrich({
      ...demoMatched,
      enteredDetails: {
        buyerName: 'Wrong Unrelated Buyer Co',
        supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
        invoiceRef: 'INV-WRONG-99',
        invoiceAmountPaise: 15000000,
      },
    });
    const mismatchRes = checkCaseDetailsAgainstInvoice(mismatched);
    expect(mismatchRes.hasBlockingMismatch).toBe(true);
    expect(getStageProgressState(mismatched).find((s) => s.id === 'reconcile').unlocked).toBe(false);
    expect(getStickyActionBarState(mismatched).action).toBe('focus_case_details_check');

    // Resolve amount & buyer via keep_entry, ref via use_doc -> unblocks
    const resolved = enrich({
      ...mismatched,
      enteredDetails: {
        ...mismatched.enteredDetails,
        invoiceRef: 'INV-2026-0814',
      },
      caseDetailsDecisions: {
        buyerName: { status: 'keep_entry', note: 'Trading subsidiary name' },
        invoiceAmountPaise: { status: 'keep_entry', note: 'Claiming partial milestone' },
      },
    });
    expect(checkCaseDetailsAgainstInvoice(resolved).hasBlockingMismatch).toBe(false);
  });

  it('loads all Sample Cases A, B, C cleanly through the new validators', () => {
    for (const c of [createSyntheticCaseA(), createSyntheticCaseB(), createSyntheticCaseC()]) {
      const parsed = CreateCaseInputSchema.safeParse({
        buyerName: c.buyerName,
        buyerEmail: c.buyerEmail,
        supplierName: c.supplierName,
        invoiceRef: c.invoiceRef,
        invoiceAmountPaise: c.invoiceTotalPaise,
        invoiceDate: c.invoiceDate,
        dueDate: c.dueDate,
        reminderIntervalDays: c.reminderIntervalDays,
      });
      expect(parsed.success).toBe(true);
      if (c.invoiceDate) expect(validateCalendarDate(c.invoiceDate).valid).toBe(true);
      if (c.dueDate) expect(validateCalendarDate(c.dueDate).valid).toBe(true);
      expect(findCaseFormatWarnings(c)).toEqual([]);
    }
  });

  it('escapes HTML/quotes safely, blocks unsafe guidance URLs, sanitizes filenames, and hardens localStorage against XSS/proto/corrupt/legacy records', () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;'
    );

    expect(isSafeOfficialGuidanceUrl('https://odr.msme.gov.in/')).toBe(true);
    expect(isSafeOfficialGuidanceUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeOfficialGuidanceUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeOfficialGuidanceUrl('http://odr.msme.gov.in/')).toBe(false);
    expect(isSafeOfficialGuidanceUrl('https://evil.example/gov.in')).toBe(false);

    const poisonedCase = enrich({
      ...createSyntheticCaseB(),
      buyerName: 'Buyer "<img onerror=alert(1) src=x>',
      guidance: {
        status: 'live',
        sourceTitle: '<script>x</script>',
        sourceUrl: 'javascript:alert(1)',
        retrievedAt: '2026-12-06T12:00:00Z',
        excerpt: 'Official excerpt with "quotes" & <tags>',
      },
    });
    const html = buildPrintableReportHtml(
      poisonedCase,
      buildRecoveryReportModel(poisonedCase, getValidationGateState(poisonedCase))
    );
    expect(html).not.toContain('<script>x</script>');
    expect(html).not.toContain('<img onerror');
    expect(html).not.toContain('javascript:alert(1)');
    expect(html).toContain('&quot;quotes&quot; &amp; &lt;tags&gt;');

    expect(sanitizeDisplayFileName('..\\..\\evil\r\n<test>.pdf')).toBe('evil_test_.pdf');
    expect(hasPdfHeaderBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe(true);
    expect(hasPdfHeaderBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBe(false); // MZ executable header

    // localStorage: old-format valid case loads cleanly with warning notice; __proto__ & unknown keys stripped; corrupt sibling skipped
    const legacyCase = {
      ...createSyntheticCaseA(),
      id: 'case-legacy-old',
      buyerName: '9', // Fails strict >=2 letters input rule, but valid structural string!
      invoiceRef: 'old ref', // Fails strict ref regex, but valid structural string!
      extraUnknownProp: 'should-strip',
    };
    const corruptCase = { id: 'broken-only-id', status: 'NOT_A_REAL_STATUS' };
    const rawPayload = `{"version":${CURRENT_SCHEMA_VERSION},"cases":[${JSON.stringify(
      legacyCase
    ).replace('{', '{"__proto__":{"polluted":"yes"},')},${JSON.stringify(corruptCase)}]}`;

    const storage = makeMemoryStorage({ [CASE_STORAGE_KEY]: rawPayload });
    const loaded = migrateCasesPayload({
      rawJson: rawPayload,
      storage,
      seedCasesFactory: createInitialSeedCases,
    });

    expect(Object.prototype.polluted).toBeUndefined();
    expect(loaded.cases).toHaveLength(1);
    expect(loaded.cases[0].id).toBe('case-legacy-old');
    expect(loaded.cases[0].extraUnknownProp).toBeUndefined();
    expect(loaded.warning).toMatch(/Skipped 1 corrupted/i);
    expect(findCaseFormatWarnings(loaded.cases[0]).length).toBeGreaterThan(0);
  });
});
