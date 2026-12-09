import { describe, expect, it } from 'vitest';
import { checkCaseEvidence } from '@shared/engines/evidenceChecker.js';
import { reconcileCaseDocuments } from '@shared/engines/reconciliationEngine.js';
import {
  checkInvoiceRefPlausibility,
  checkPartyNamePlausibility,
  computeGstinCheckChar,
  GSTIN_CHARS,
  INVOICE_REF_PLAUSIBILITY_MESSAGE,
  PARTY_PLAUSIBILITY_MESSAGE,
  validateExtractedFieldByType,
  validateInvoiceRef,
  validateOptionalAddress,
  validateOptionalChallanRef,
  validateOptionalContactName,
  validateOptionalGstin,
  validateOptionalPoRef,
  validatePartyName,
  validatePaymentReference,
  validateRupeeAmountInput,
} from '@shared/schemas/inputValidation.js';
import {
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../data/syntheticCases.js';
import { CreateCaseInputSchema } from '../schemas/index.js';
import {
  checkCaseDetailsAgainstInvoice,
  findCaseFormatWarnings,
  getFurthestAllowedStage,
  getStickyActionBarState,
} from './workspaceActions.js';

function makeSyntheticGstin(stateCode = '27', body = 'AAACA1234A1Z') {
  const first14 = `${stateCode}${body}`.toUpperCase();
  const check = computeGstinCheckChar(first14);
  return `${first14}${check}`;
}

function flipCheckChar(gstin) {
  const current = gstin[14];
  const idx = GSTIN_CHARS.indexOf(current);
  const nextChar = GSTIN_CHARS[(idx + 1) % GSTIN_CHARS.length];
  return `${gstin.slice(0, 14)}${nextChar}`;
}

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

describe('Create Case Field-Aware Plausibility & Placeholder Validation', () => {
  it('flags and blocks meaningless Buyer/Supplier placeholder names ("ddd", "aaaa", "xxxxx", "12345", "abc", "test", "dummy")', () => {
    for (const badName of [
      'ddd',
      'aaaa',
      'xxxxx',
      'ZZZZZ',
      'a a a a',
      'ab cd',
      'A B C D',
      'JK Co',
      'abc',
      'xy',
      '12345',
      'test',
      'dummy',
      'Test Pvt Ltd',
      'Dummy Enterprises',
      'placeholder',
      'qwerty',
    ]) {
      expect(validatePartyName(badName, 'Buyer company').valid).toBe(false);
      if (!/^\d+$/.test(badName) && badName.length >= 2) {
        const res = checkPartyNamePlausibility(badName, 'Buyer company');
        expect(res.unusual).toBe(true);
        expect(res.blockingError).toBeTruthy();
      }
    }
  });

  it('allows legitimate Indian business names, abbreviations, and real patterns containing "Testing"', () => {
    for (const validName of [
      'SS Enterprises',
      'MMM Traders',
      'M/s Om Traders',
      'K. K. Mills',
      'X Ltd',
      '3M India',
      'Apex Testing Labs Pvt. Ltd.',
      'Kaveri Precision Castings Pvt. Ltd.',
      'Vindhya Alloy Forgings Pvt. Ltd.',
      'Acme Widgets',
      'ओम ट्रेडर्स',
    ]) {
      expect(validatePartyName(validName, 'Company').valid).toBe(true);
      expect(checkPartyNamePlausibility(validName)).toEqual({
        unusual: false,
        message: null,
        blockingError: null,
      });
    }

    for (const emptyVal of ['', '   ']) {
      expect(checkPartyNamePlausibility(emptyVal)).toEqual({
        unusual: false,
        message: null,
        blockingError: null,
      });
    }
  });

  it('rejects meaningless Invoice, PO, Challan & Payment references while preserving legitimate identifiers', () => {
    for (const badRef of [
      'ddd',
      'aaaa',
      'xxxxx',
      'I1',
      'INV',
      '123',
      'ABCD',
      'INV-ABC',
      'INVOICE',
      'test',
      'dummy',
      'TEST-123',
      'DUMMY-01',
      '0000',
      '11111',
    ]) {
      expect(validateInvoiceRef(badRef).valid).toBe(false);
      expect(validateOptionalPoRef(badRef).valid).toBe(false);
      expect(validateOptionalChallanRef(badRef).valid).toBe(false);
      expect(checkInvoiceRefPlausibility(badRef).unusual).toBe(true);
    }

    for (const okRef of ['INV-2026-0901', 'I-01', 'INV1', 'PO-2026-409', 'DC-001', 'MMM-2026-01']) {
      expect(validateInvoiceRef(okRef).valid).toBe(true);
      expect(validateOptionalPoRef(okRef).valid).toBe(true);
      expect(validateOptionalChallanRef(okRef).valid).toBe(true);
      expect(checkInvoiceRefPlausibility(okRef).unusual).toBe(false);
    }

    expect(validateOptionalPoRef('').valid).toBe(true);
    expect(validateOptionalPoRef(null).value).toBeNull();
    expect(validateOptionalChallanRef('').valid).toBe(true);
    expect(validatePaymentReference('ddd').valid).toBe(false);
    expect(validatePaymentReference('dummy').valid).toBe(false);
    expect(validatePaymentReference('UTR-ADV').valid).toBe(true);
    expect(validatePaymentReference('UTR-905100').valid).toBe(true);
    expect(
      validateExtractedFieldByType({ key: 'po_number', label: 'PO Number' }, 'ddd').valid
    ).toBe(false);
    expect(
      validateExtractedFieldByType({ key: 'po_number', label: 'PO Number' }, 'PO-2026-409').valid
    ).toBe(true);
  });

  it('validates optional Contact Names (allowing genuine initials) and Addresses (allowing legitimate short Indian addresses)', () => {
    // Contact names: blank optional passes; genuine initials pass; placeholders fail
    expect(validateOptionalContactName('').valid).toBe(true);
    expect(validateOptionalContactName(null).value).toBeNull();
    for (const okContact of ['R. K.', 'A. K. Rao', 'J. P.', 'S. Roy', 'Om', 'Li', 'P. V. Nair']) {
      expect(validateOptionalContactName(okContact).valid).toBe(true);
    }
    for (const badContact of ['ddd', 'aaaa', 'xxxxx', 'test', 'dummy', '12345', 'Rao12']) {
      expect(validateOptionalContactName(badContact).valid).toBe(false);
    }

    // Addresses: blank optional passes; legitimate short Indian addresses pass; placeholders fail
    expect(validateOptionalAddress('').valid).toBe(true);
    expect(validateOptionalAddress(null).value).toBeNull();
    for (const okAddr of [
      'Plot 4, Pune',
      'G-12, Okhla',
      'MG Rd, BLR',
      '12 MG Road, Bengaluru',
      'MIDC Bhosari, Pune 411026',
    ]) {
      expect(validateOptionalAddress(okAddr).valid).toBe(true);
    }
    for (const badAddr of ['ddd', 'aaaa', 'xxxxx', '12345', 'test', 'dummy', 'dummy address', 'asdf']) {
      expect(validateOptionalAddress(badAddr).valid).toBe(false);
    }
  });

  it('blocks "ddd", "aaaa", "xxxxx", "test", "dummy" in CreateCaseInputSchema while keeping valid amounts (10000, 150000, 200000) & sample cases passing', () => {
    const dddAllNonMonetary = CreateCaseInputSchema.safeParse({
      buyerName: 'ddd',
      supplierName: 'ddd',
      invoiceRef: 'ddd',
      poRef: 'ddd',
      challanRef: 'ddd',
      buyerContactName: 'ddd',
      buyerAddress: 'ddd',
      buyerGstin: 'ddd',
      supplierGstin: 'ddd',
      invoiceAmountPaise: 15000000,
    });
    expect(dddAllNonMonetary.success).toBe(false);
    const paths = dddAllNonMonetary.error.issues.map((i) => i.path[0]);
    expect(paths).toContain('buyerName');
    expect(paths).toContain('supplierName');
    expect(paths).toContain('invoiceRef');
    expect(paths).toContain('poRef');
    expect(paths).toContain('challanRef');
    expect(paths).toContain('buyerContactName');
    expect(paths).toContain('buyerAddress');
    expect(paths).toContain('buyerGstin');
    expect(paths).toContain('supplierGstin');

    // Placeholder invoice ref alone still blocks creation even when company names look valid
    const badRefOnly = CreateCaseInputSchema.safeParse({
      buyerName: 'SS Enterprises',
      supplierName: 'MMM Traders',
      invoiceRef: 'ABCD',
      invoiceAmountPaise: 1000000,
    });
    expect(badRefOnly.success).toBe(false);

    // Monetary integers pass cleanly without any text plausibility checks
    for (const rupeesStr of ['10000', '150000', '200000']) {
      const rupeeCheck = validateRupeeAmountInput(rupeesStr);
      expect(rupeeCheck.valid).toBe(true);
      const validCase = CreateCaseInputSchema.safeParse({
        buyerName: 'SS Enterprises',
        supplierName: 'MMM Traders',
        invoiceRef: 'INV-2026-0901',
        invoiceAmountPaise: rupeeCheck.paise,
      });
      expect(validCase.success).toBe(true);
    }

    // Existing synthetic Cases A, B, C still validate cleanly
    for (const synCase of [createSyntheticCaseA(), createSyntheticCaseB(), createSyntheticCaseC()]) {
      const parsed = CreateCaseInputSchema.safeParse({
        buyerName: synCase.buyerName,
        buyerEmail: synCase.buyerEmail,
        supplierName: synCase.supplierName,
        invoiceRef: synCase.invoiceRef,
        invoiceAmountPaise: synCase.invoiceTotalPaise,
      });
      expect(parsed.success).toBe(true);
    }
  });
});

describe('Optional GSTIN Validator (Synthetic Checksum Generated) & Case Details Comparison', () => {
  it('treats blank/null GSTIN as valid & optional, and accepts valid synthetic GSTINs as "Format valid"', () => {
    for (const emptyVal of ['', '   ', null, undefined]) {
      expect(validateOptionalGstin(emptyVal)).toEqual({
        valid: true,
        provided: false,
        value: null,
        statusLabel: null,
        error: null,
      });
    }

    const synMh = makeSyntheticGstin('27', 'SYNTH0001A1Z');
    const synKa = makeSyntheticGstin('29', 'SYNTH0002B2Z');
    const synLadakh = makeSyntheticGstin('38', 'SYNTH0003C1Z');
    const synOtherTerr = makeSyntheticGstin('97', 'SYNTH0004D1Z');

    for (const gstin of [synMh, synKa, synLadakh, synOtherTerr]) {
      const res = validateOptionalGstin(gstin, 'Supplier GSTIN');
      expect(res.valid).toBe(true);
      expect(res.provided).toBe(true);
      expect(res.value).toBe(gstin);
      expect(res.statusLabel).toBe('Format valid');
      expect(res.statusLabel.toLowerCase()).not.toMatch(/registered|active|verified/);
    }
  });

  it('normalizes lowercase GSTIN input to trimmed uppercase cleanly', () => {
    const synUpper = makeSyntheticGstin('29', 'SYNTH1111E1Z');
    const lowerWithSpaces = `  ${synUpper.toLowerCase()}  `;
    const res = validateOptionalGstin(lowerWithSpaces, 'Buyer GSTIN');
    expect(res.valid).toBe(true);
    expect(res.value).toBe(synUpper);
    expect(res.statusLabel).toBe('Format valid');

    const schemaParsed = CreateCaseInputSchema.safeParse({
      buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
      supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
      buyerGstin: lowerWithSpaces,
      supplierGstin: makeSyntheticGstin('27', 'SYNTH2222F1Z').toLowerCase(),
      invoiceRef: 'INV-2026-0814',
      invoiceAmountPaise: 20000000,
    });
    expect(schemaParsed.success).toBe(true);
    expect(schemaParsed.data.buyerGstin).toBe(synUpper);
    expect(schemaParsed.data.supplierGstin).toBe(makeSyntheticGstin('27', 'SYNTH2222F1Z'));
  });

  it('rejects wrong checksum, wrong length, wrong structure, and wrong state code with "GSTIN format looks wrong"', () => {
    const validSyn = makeSyntheticGstin('27', 'SYNTH9999G1Z');

    // Wrong checksum
    const badCheck = validateOptionalGstin(flipCheckChar(validSyn), 'Supplier GSTIN');
    expect(badCheck.valid).toBe(false);
    expect(badCheck.statusLabel).toBe('GSTIN format looks wrong');
    expect(badCheck.error).toBe('GSTIN format looks wrong');

    // Wrong length (too short / too long)
    const tooShort = validateOptionalGstin(validSyn.slice(0, 14));
    expect(tooShort.valid).toBe(false);
    expect(tooShort.statusLabel).toBe('GSTIN format looks wrong');

    const tooLong = validateOptionalGstin(`${validSyn}1`);
    expect(tooLong.valid).toBe(false);
    expect(tooLong.statusLabel).toBe('GSTIN format looks wrong');

    // Wrong state codes even when check character is mathematically computed
    for (const invalidState of ['00', '39', '45', '99']) {
      const badStateGstin = makeSyntheticGstin(invalidState, 'SYNTH8888H1Z');
      const stateRes = validateOptionalGstin(badStateGstin);
      expect(stateRes.valid).toBe(false);
      expect(stateRes.statusLabel).toBe('GSTIN format looks wrong');
      expect(stateRes.error).toBe('GSTIN format looks wrong');
    }

    // Wrong entity char (0 not allowed at pos 13) or non-Z 14th char
    const zeroEntity = makeSyntheticGstin('27', 'SYNTH7777J0Z');
    expect(validateOptionalGstin(zeroEntity).valid).toBe(false);
    expect(validateOptionalGstin(zeroEntity).statusLabel).toBe('GSTIN format looks wrong');

    // Schema rejects invalid optional GSTIN with expected error message
    const failedSchema = CreateCaseInputSchema.safeParse({
      buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
      supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
      supplierGstin: flipCheckChar(validSyn),
      invoiceRef: 'INV-2026-0814',
      invoiceAmountPaise: 20000000,
    });
    expect(failedSchema.success).toBe(false);
    expect(failedSchema.error.issues[0].message).toBe('GSTIN format looks wrong');
  });

  it('compares entered GSTINs against invoice-extracted GSTINs in Case details check and reuses mismatch resolution', () => {
    const baseB = createSyntheticCaseB();
    const enteredSup = makeSyntheticGstin('27', 'SYNSP1000A1Z');
    const enteredBuy = makeSyntheticGstin('29', 'SYNBY2000B1Z');
    const differentDocSup = makeSyntheticGstin('24', 'SYNSP9999C1Z');

    const matchedCase = enrich({
      ...baseB,
      id: 'case-gstin-match',
      syntheticTag: null,
      activeStage: 'extract',
      buyerGstin: enteredBuy,
      supplierGstin: enteredSup,
      enteredDetails: {
        buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
        supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
        buyerGstin: enteredBuy,
        supplierGstin: enteredSup,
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
          extractedBuyerGstin: enteredBuy,
          extractedSupplierGstin: enteredSup,
          extractedInvoiceRef: 'INV-2026-0814',
          extractedAmountPaise: 20000000,
        },
      ],
      extractedFields: [
        {
          id: 'f1',
          docId: 'doc-inv',
          label: 'Invoice Total',
          value: '₹2,00,000',
          needsReview: false,
          confirmed: true,
          evidenceStatus: 'verified',
        },
      ],
    });

    const matchResult = checkCaseDetailsAgainstInvoice(matchedCase);
    expect(matchResult.applicable).toBe(true);
    expect(matchResult.hasBlockingMismatch).toBe(false);
    expect(matchResult.rows.find((r) => r.key === 'supplierGstin').status).toBe('match');
    expect(matchResult.rows.find((r) => r.key === 'buyerGstin').status).toBe('match');
    expect(findCaseFormatWarnings(matchedCase)).toEqual([]);

    // Mismatch blocks Reconcile through existing Case details gate
    const mismatchedCase = enrich({
      ...matchedCase,
      documents: [
        {
          ...matchedCase.documents[0],
          extractedSupplierGstin: differentDocSup,
        },
      ],
    });
    const mismatchResult = checkCaseDetailsAgainstInvoice(mismatchedCase);
    expect(mismatchResult.hasBlockingMismatch).toBe(true);
    expect(mismatchResult.rows.find((r) => r.key === 'supplierGstin')).toMatchObject({
      status: 'mismatch',
      blocking: true,
      userDisplay: enteredSup,
      docDisplay: differentDocSup,
    });
    expect(getFurthestAllowedStage(mismatchedCase)).toBe('validate');
    expect(getStickyActionBarState(mismatchedCase).action).toBe('focus_case_details_check');

    // Resolving via keep_entry unblocks Reconcile
    const resolvedKeep = enrich({
      ...mismatchedCase,
      caseDetailsDecisions: {
        supplierGstin: { status: 'keep_entry', note: 'Branch unit GSTIN for billing' },
      },
    });
    expect(checkCaseDetailsAgainstInvoice(resolvedKeep).hasBlockingMismatch).toBe(false);
    expect(getFurthestAllowedStage(resolvedKeep)).toBe('reconcile');

    // Non-blocking when entered GSTIN was not extracted on invoice
    const unextractedDoc = enrich({
      ...matchedCase,
      documents: [
        {
          ...matchedCase.documents[0],
          extractedSupplierGstin: null,
          extractedBuyerGstin: null,
        },
      ],
    });
    const unextractedCheck = checkCaseDetailsAgainstInvoice(unextractedDoc);
    expect(unextractedCheck.hasBlockingMismatch).toBe(false);
    expect(unextractedCheck.rows.find((r) => r.key === 'supplierGstin').status).toBe(
      'not_extracted'
    );

    // Unlabeled GSTIN field in extractedFields must NOT be silently assumed as Supplier GSTIN
    const unlabeledFieldCase = enrich({
      ...unextractedDoc,
      extractedFields: [
        ...unextractedDoc.extractedFields,
        {
          id: 'f-gstin-unlabeled',
          docId: 'doc-inv',
          key: 'gstin',
          label: 'GSTIN',
          value: differentDocSup,
          needsReview: false,
          confirmed: true,
          evidenceStatus: 'verified',
        },
      ],
    });
    const unlabeledCheck = checkCaseDetailsAgainstInvoice(unlabeledFieldCase);
    expect(unlabeledCheck.hasBlockingMismatch).toBe(false);
    expect(unlabeledCheck.rows.find((r) => r.key === 'supplierGstin').status).toBe(
      'not_extracted'
    );
  });

  it('does NOT warn on legitimate short MSME names with business words and preserves existing short/Indic patterns', () => {
    for (const okName of ['M/s Om Traders', 'K. K. Mills', '3M India', 'ओम ट्रेडर्स', 'ABC Pvt Ltd']) {
      expect(checkPartyNamePlausibility(okName)).toEqual({
        unusual: false,
        message: null,
        blockingError: null,
      });
    }
    expect(checkPartyNamePlausibility('A-A-A-A')).toMatchObject({
      unusual: true,
      message: PARTY_PLAUSIBILITY_MESSAGE,
    });
    expect(checkInvoiceRefPlausibility('I-1')).toMatchObject({
      unusual: true,
      message: INVOICE_REF_PLAUSIBILITY_MESSAGE,
    });
  });
});
