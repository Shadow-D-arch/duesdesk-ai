import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { computeGstinCheckChar } from '../../shared/schemas/inputValidation.js';
import { createApp } from '../src/app.js';

function makeSyntheticGstin(stateCode = '27', body = 'SYNTH1234A1Z') {
  const first14 = `${stateCode}${body}`.toUpperCase();
  return `${first14}${computeGstinCheckChar(first14)}`;
}

describe('Server Case Creation API Plausibility & Placeholder Enforcement (/api/cases)', () => {
  const app = createApp({ disableRateLimit: true });

  it('rejects direct API submissions with "ddd" in every non-monetary field', async () => {
    const res = await request(app).post('/api/cases').send({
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

    expect(res.status).toBe(400);
    expect(res.body.status).toBe('error');
    expect(res.body.fieldErrors.buyerName).toBeTruthy();
    expect(res.body.fieldErrors.supplierName).toBeTruthy();
    expect(res.body.fieldErrors.invoiceRef).toBeTruthy();
    expect(res.body.fieldErrors.poRef).toBeTruthy();
    expect(res.body.fieldErrors.challanRef).toBeTruthy();
    expect(res.body.fieldErrors.buyerContactName).toBeTruthy();
    expect(res.body.fieldErrors.buyerAddress).toBeTruthy();
    expect(res.body.fieldErrors.buyerGstin).toBe('GSTIN format looks wrong');
    expect(res.body.fieldErrors.supplierGstin).toBe('GSTIN format looks wrong');
  });

  it('rejects repeated chars and obvious placeholders ("aaaa", "xxxxx", "test", "dummy", "12345" company name, "abc") via /api/cases/validate', async () => {
    const invalidPayloads = [
      { buyerName: 'aaaa', supplierName: 'MMM Traders', invoiceRef: 'INV-2026-01', invoiceAmountPaise: 1000000 },
      { buyerName: 'xxxxx', supplierName: 'MMM Traders', invoiceRef: 'INV-2026-01', invoiceAmountPaise: 1000000 },
      { buyerName: '12345', supplierName: 'MMM Traders', invoiceRef: 'INV-2026-01', invoiceAmountPaise: 1000000 },
      { buyerName: 'abc', supplierName: 'MMM Traders', invoiceRef: 'INV-2026-01', invoiceAmountPaise: 1000000 },
      { buyerName: 'test', supplierName: 'MMM Traders', invoiceRef: 'INV-2026-01', invoiceAmountPaise: 1000000 },
      { buyerName: 'dummy', supplierName: 'MMM Traders', invoiceRef: 'INV-2026-01', invoiceAmountPaise: 1000000 },
      { buyerName: 'SS Enterprises', supplierName: 'MMM Traders', invoiceRef: 'test', invoiceAmountPaise: 1000000 },
      { buyerName: 'SS Enterprises', supplierName: 'MMM Traders', invoiceRef: 'dummy', invoiceAmountPaise: 1000000 },
    ];

    for (const payload of invalidPayloads) {
      const res = await request(app).post('/api/cases/validate').send(payload);
      expect(res.status).toBe(400);
      expect(res.body.status).toBe('error');
    }
  });

  it('accepts legitimate Indian business names, initials, addresses, synthetic GSTINs, blank optionals, and valid amounts', async () => {
    const buyerGstin = makeSyntheticGstin('29', 'SYNBK1000A1Z');
    const supplierGstin = makeSyntheticGstin('27', 'SYNSP2000B1Z');

    const res = await request(app)
      .post('/api/cases')
      .send({
        buyerName: 'SS Enterprises',
        supplierName: 'MMM Traders',
        invoiceRef: 'inv-2026-0901',
        poRef: 'po-2026-409',
        challanRef: '',
        buyerContactName: 'R. K.',
        buyerAddress: 'Plot 4, Pune',
        buyerGstin: buyerGstin.toLowerCase(),
        supplierGstin: '',
        invoiceAmountPaise: 15000000,
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('ok');
    expect(res.body.caseInput.buyerName).toBe('SS Enterprises');
    expect(res.body.caseInput.supplierName).toBe('MMM Traders');
    expect(res.body.caseInput.invoiceRef).toBe('INV-2026-0901');
    expect(res.body.caseInput.poRef).toBe('PO-2026-409');
    expect(res.body.caseInput.challanRef).toBeNull();
    expect(res.body.caseInput.buyerContactName).toBe('R. K.');
    expect(res.body.caseInput.buyerAddress).toBe('Plot 4, Pune');
    expect(res.body.caseInput.buyerGstin).toBe(buyerGstin);
    expect(res.body.caseInput.supplierGstin).toBeNull();

    // Also confirm valid X Ltd / M/s Om Traders / K. K. Mills with 200000 INR integer paise
    const shortRes = await request(app)
      .post('/api/cases/validate')
      .send({
        buyerName: 'M/s Om Traders',
        supplierName: 'K. K. Mills',
        invoiceRef: 'I-01',
        supplierGstin,
        invoiceAmountPaise: 20000000,
      });
    expect(shortRes.status).toBe(200);
    expect(shortRes.body.caseInput.supplierGstin).toBe(supplierGstin);
  });
});
