import { describe, expect, it } from 'vitest';
import { checkCaseEvidence } from '../shared/engines/evidenceChecker.js';
import { reconcileCaseDocuments } from '../shared/engines/reconciliationEngine.js';
import { CaseRecordSchema, CreateCaseInputSchema } from '../client/src/schemas/index.js';
import {
  createSyntheticCaseA,
  createSyntheticCaseB,
  createSyntheticCaseC,
} from '../client/src/data/syntheticCases.js';

describe('evidenceChecker & Zod schemas', () => {
  it('reports 100% readiness on clean Case A', () => {
    const caseA = createSyntheticCaseA();
    const recon = reconcileCaseDocuments(caseA);
    const ev = checkCaseEvidence(caseA, recon);
    expect(ev.missing).toHaveLength(0);
    expect(ev.conflicting).toHaveLength(0);
    expect(ev.needsConfirmation).toHaveLength(0);
    expect(ev.counts.readinessPct).toBe(100);
  });

  it('flags conflicting delivery & human confirmation on Case B', () => {
    const caseB = createSyntheticCaseB();
    const recon = reconcileCaseDocuments(caseB);
    const ev = checkCaseEvidence(caseB, recon);
    expect(ev.conflicting.length).toBeGreaterThan(0);
    expect(ev.needsConfirmation.length).toBeGreaterThan(0);
    expect(ev.counts.verifiedDocs).toBe(4);
  });

  it('flags missing due date and missing delivery record on Case C', () => {
    const caseC = createSyntheticCaseC();
    const recon = reconcileCaseDocuments(caseC);
    const ev = checkCaseEvidence(caseC, recon);
    const missingIds = ev.missing.map((m) => m.id);
    expect(missingIds).toContain('miss-challan');
    expect(missingIds).toContain('miss-due-date');
    expect(ev.needsConfirmation.length).toBeGreaterThanOrEqual(2);
  });

  it('validates all synthetic cases and rejects float paise amounts via Zod', () => {
    expect(CaseRecordSchema.safeParse(createSyntheticCaseA()).success).toBe(true);
    expect(CaseRecordSchema.safeParse(createSyntheticCaseB()).success).toBe(true);
    expect(CaseRecordSchema.safeParse(createSyntheticCaseC()).success).toBe(true);

    const floatCheck = CreateCaseInputSchema.safeParse({
      buyerName: 'Test Buyer',
      buyerEmail: 'ap@test.example',
      supplierName: 'Test Supplier',
      invoiceRef: 'INV-1',
      invoiceAmountPaise: 1234.5,
      reminderIntervalDays: 7,
    });
    expect(floatCheck.success).toBe(false);
  });
});
