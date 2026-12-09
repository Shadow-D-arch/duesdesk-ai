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
  validateOptionalGstin,
} from '@shared/schemas/inputValidation.js';
import { createSyntheticCaseB } from '../data/syntheticCases.js';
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

describe('Create Case Soft Plausibility Warnings (Non-blocking)', () => {
  it('warns on Buyer/Supplier names with repeated single character, no 3+ letter word, or < 4 letters total', () => {
    for (const unusualName of ['aaaa', 'ZZZZZ', 'a a a a', 'ab cd', 'A B C D', 'JK Co', 'abc', 'xy']) {
      const res = checkPartyNamePlausibility(unusualName);
      expect(res).toEqual({
        unusual: true,
        message: PARTY_PLAUSIBILITY_MESSAGE,
      });
    }
  });

  it('does NOT warn for common real business patterns like "SS Enterprises", "MMM Traders", or normal company names', () => {
    for (const validName of [
      'SS Enterprises',
      'MMM Traders',
      'X Ltd',
      'Kaveri Precision Castings Pvt. Ltd.',
      'Vindhya Alloy Forgings Pvt. Ltd.',
      'Acme Widgets',
      '',
      '   ',
    ]) {
      const res = checkPartyNamePlausibility(validName);
      expect(res).toEqual({
        unusual: false,
        message: null,
      });
    }
  });

  it('warns on Invoice references shorter than 4 characters or without digits, and skips valid references', () => {
    for (const unusualRef of ['I1', 'INV', '123', 'ABCD', 'INV-ABC', 'INVOICE']) {
      const res = checkInvoiceRefPlausibility(unusualRef);
      expect(res).toEqual({
        unusual: true,
        message: INVOICE_REF_PLAUSIBILITY_MESSAGE,
      });
    }

    for (const okRef of ['', 'INV-2026-0901', 'I-01', 'INV1', 'PO25']) {
      expect(checkInvoiceRefPlausibility(okRef)).toEqual({
        unusual: false,
        message: null,
      });
    }
  });

  it('never blocks case creation when plausibility warnings trigger', () => {
    const parsed = CreateCaseInputSchema.safeParse({
      buyerName: 'aaaa',
      supplierName: 'ab cd',
      invoiceRef: 'ABCD',
      invoiceAmountPaise: 500000,
    });
    expect(parsed.success).toBe(true);
    expect(checkPartyNamePlausibility(parsed.data.buyerName).unusual).toBe(true);
    expect(checkPartyNamePlausibility(parsed.data.supplierName).unusual).toBe(true);
    expect(checkInvoiceRefPlausibility(parsed.data.invoiceRef).unusual).toBe(true);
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
  });
});
