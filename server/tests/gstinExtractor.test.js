import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { computeGstinCheckChar } from '../../shared/schemas/inputValidation.js';
import { createApp } from '../src/app.js';
import {
  extractGstinsFromFields,
  extractInvoiceGstinsFromText,
} from '../src/services/gstinExtractor.js';

function makeSyntheticGstin(stateCode = '27', body = 'SYNTH1234A1Z') {
  const first14 = `${stateCode}${body}`.toUpperCase();
  return `${first14}${computeGstinCheckChar(first14)}`;
}

describe('Invoice GSTIN Extraction Helper & Route Enrichment', () => {
  it('extracts Supplier and Buyer GSTINs accurately from invoice text', () => {
    const supplierGstin = makeSyntheticGstin('27', 'SYNSP1111A1Z');
    const buyerGstin = makeSyntheticGstin('29', 'SYNBY2222B1Z');

    const invoiceText = [
      'TAX INVOICE — INV-2026-8801',
      'Supplier: Vindhya Alloy Forgings Pvt. Ltd.',
      `Supplier GSTIN: ${supplierGstin}`,
      'Bill To:',
      'Kaveri Precision Castings Pvt. Ltd.',
      `GSTIN/UIN: ${buyerGstin.toLowerCase()}`,
      'Invoice Total: INR 2,00,000.00',
    ].join('\n');

    expect(extractInvoiceGstinsFromText(invoiceText)).toEqual({
      supplierGstin,
      buyerGstin,
    });
  });

  it('handles inline paired Supplier GSTIN | Buyer GSTIN lines without swapping roles', () => {
    const supplierGstin = makeSyntheticGstin('24', 'SYNSU3333C1Z');
    const buyerGstin = makeSyntheticGstin('33', 'SYNBU4444D1Z');

    const line = `Supplier GSTIN: ${supplierGstin}   |   Buyer GSTIN: ${buyerGstin}`;
    expect(extractInvoiceGstinsFromText(line)).toEqual({
      supplierGstin,
      buyerGstin,
    });
  });

  it('extracts GSTINs from AI-returned fields when present', () => {
    const supplierGstin = makeSyntheticGstin('07', 'SYNAI5555E1Z');
    const buyerGstin = makeSyntheticGstin('27', 'SYNAI6666F1Z');

    expect(
      extractGstinsFromFields([
        { key: 'supplier_gstin', label: 'Supplier GSTIN', value: supplierGstin },
        { key: 'buyer_gstin', label: 'Buyer GSTIN', value: buyerGstin },
      ])
    ).toEqual({
      supplierGstin,
      buyerGstin,
    });
  });

  it('enriches extracted invoice documents in POST /api/documents/extract cleanly', async () => {
    const supplierGstin = makeSyntheticGstin('27', 'SYNRP7777G1Z');
    const buyerGstin = makeSyntheticGstin('29', 'SYNRP8888H1Z');

    const invoiceText = [
      'GST TAX INVOICE INV-2026-9001',
      'Supplier: Vindhya Alloy Forgings Pvt. Ltd.',
      `Supplier GSTIN: ${supplierGstin}`,
      'Buyer: Kaveri Precision Castings Pvt. Ltd.',
      `Buyer GSTIN: ${buyerGstin}`,
      'Invoice Date: 2026-11-06',
      'Due Date: 2026-11-30',
      'Invoice Total Amount: INR 2,00,000.00',
    ].join('\n');

    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                documentType: 'invoice',
                relevanceStatus: 'relevant',
                confidenceScore: 0.98,
                classificationReason: 'Tax invoice with supplier and buyer GSTINs.',
                documentCode: 'INV-2026-9001',
                title: 'GST Tax Invoice',
                issuer: 'Vindhya Alloy Forgings Pvt. Ltd.',
                buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
                issuedDate: '2026-11-06',
                dueDate: '2026-11-30',
                paymentTerms: '24 days',
                primaryAmountText: '2,00,000.00',
                paymentReference: null,
                summary: 'Tax invoice INV-2026-9001 for INR 2,00,000.00',
                fields: [
                  {
                    key: 'primary_amount',
                    label: 'Invoice Total',
                    value: '2,00,000.00',
                    confidence: 'high',
                    reviewRequired: false,
                    evidence: {
                      field: 'primaryAmountText',
                      page: 1,
                      sourceText: 'Invoice Total Amount: INR 2,00,000.00',
                    },
                  },
                ],
              }),
            },
          },
        ],
      }),
    }));

    const app = createApp({
      envConfig: {
        nvidiaApiKey: 'test-key',
        nvidiaModel: 'test-model',
        nvidiaBaseUrl: 'https://mock.nvidia.local/v1',
        disablePrivatePrompt: true,
      },
      fetchImpl: mockFetch,
      extractTextFn: async () => ({
        readable: true,
        pageCount: 1,
        pages: [{ page: 1, text: invoiceText }],
      }),
      disableRateLimit: true,
    });

    const res = await request(app)
      .post('/api/documents/extract')
      .attach('files', Buffer.from('%PDF-1.4\n% synthetic test\n%%EOF', 'utf8'), 'invoice.pdf');

    expect(res.status).toBe(200);
    expect(res.body.documents).toHaveLength(1);
    expect(res.body.documents[0].extractedSupplierGstin).toBe(supplierGstin);
    expect(res.body.documents[0].extractedBuyerGstin).toBe(buyerGstin);
  });
});
