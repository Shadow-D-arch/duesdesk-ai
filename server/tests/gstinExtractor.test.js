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

  it('handles Buyer-first layout with 4-line address blocks and "from invoice date" phrasing without swapping roles', () => {
    const supplierGstin = makeSyntheticGstin('27', 'SYNSP5151A1Z');
    const buyerGstin = makeSyntheticGstin('29', 'SYNBY5252B1Z');

    const invoiceText = [
      'TAX INVOICE INV-2026-4401',
      'Buyer / Bill To:',
      'Kaveri Precision Castings Pvt. Ltd.',
      'Plot 42, Electronic City Phase 2',
      'Bengaluru, Karnataka 560100',
      'Terms: 30 days from invoice date',
      `GSTIN: ${buyerGstin}`,
      '',
      'Sold By / Supplier:',
      'Vindhya Alloy Forgings Pvt. Ltd.',
      'MIDC Bhosari, Pune 411026',
      `GSTIN/UIN: ${supplierGstin}`,
      'Total: INR 1,50,000.00',
    ].join('\n');

    expect(extractInvoiceGstinsFromText(invoiceText)).toEqual({
      supplierGstin,
      buyerGstin,
    });
  });

  it('handles adjacent Buyer+Supplier inline labels and trailing role labels accurately', () => {
    const supplierGstin = makeSyntheticGstin('24', 'SYNSP6161C1Z');
    const buyerGstin = makeSyntheticGstin('33', 'SYNBY6262D1Z');

    const singleLineAdj = `Buyer: Kaveri Co  Supplier GSTIN: ${supplierGstin}`;
    expect(extractInvoiceGstinsFromText(singleLineAdj)).toEqual({
      supplierGstin,
      buyerGstin: null,
    });

    const trailingLabels = `${supplierGstin} (Supplier) | ${buyerGstin} (Buyer)`;
    expect(extractInvoiceGstinsFromText(trailingLabels)).toEqual({
      supplierGstin,
      buyerGstin,
    });
  });

  it('refuses to guess when labels are missing, buyer-only, two-column ambiguous, or conflicting', () => {
    const gstinA = makeSyntheticGstin('27', 'SYNAM7171E1Z');
    const gstinB = makeSyntheticGstin('29', 'SYNAM7272F1Z');
    const transporterGstin = makeSyntheticGstin('24', 'SYNTR7373G1Z');

    // 1. Single unlabeled GSTIN under "TAX INVOICE" header -> do NOT invent supplier role
    const missingLabels = [
      'GST TAX INVOICE',
      'INV-2026-3001',
      'Acme Metals Pvt. Ltd.',
      'Omega Castings Ltd.',
      `GSTIN: ${gstinA}`,
    ].join('\n');
    expect(extractInvoiceGstinsFromText(missingLabels)).toEqual({
      supplierGstin: null,
      buyerGstin: null,
    });

    // 2. Buyer-only GSTIN must NEVER populate supplierGstin
    const buyerOnly = [
      'TAX INVOICE',
      'Bill To: Kaveri Precision Castings Pvt. Ltd.',
      `GSTIN: ${gstinB}`,
    ].join('\n');
    expect(extractInvoiceGstinsFromText(buyerOnly)).toEqual({
      supplierGstin: null,
      buyerGstin: gstinB,
    });

    // 3. Flattened two-column header with unlabeled GSTINs -> conservative null
    const twoColumnUnlabeled = [
      'Supplier Details:               Buyer Details:',
      'Vindhya Forgings                Kaveri Castings',
      `GSTIN: ${gstinA}                GSTIN: ${gstinB}`,
    ].join('\n');
    expect(extractInvoiceGstinsFromText(twoColumnUnlabeled)).toEqual({
      supplierGstin: null,
      buyerGstin: null,
    });

    // 4. Transporter / courier GSTIN ignored completely
    const withTransporter = [
      'TAX INVOICE',
      `Transporter GSTIN: ${transporterGstin}`,
      `Buyer GSTIN: ${gstinB}`,
    ].join('\n');
    expect(extractInvoiceGstinsFromText(withTransporter)).toEqual({
      supplierGstin: null,
      buyerGstin: gstinB,
    });

    // 5. Conflicting multiple Supplier GSTINs -> ambiguous null
    const conflictingSupplier = [
      `Supplier GSTIN: ${gstinA}`,
      `Vendor GSTIN: ${gstinB}`,
    ].join('\n');
    expect(extractInvoiceGstinsFromText(conflictingSupplier)).toEqual({
      supplierGstin: null,
      buyerGstin: null,
    });

    // 6. Unlabeled extracted field must NOT silently become Supplier GSTIN
    expect(
      extractGstinsFromFields([
        { key: 'gstin', label: 'GSTIN', value: gstinB },
        { key: 'transporter_gstin', label: 'Transporter GSTIN', value: transporterGstin },
      ])
    ).toEqual({
      supplierGstin: null,
      buyerGstin: null,
    });
  });

  it('prefers primary Bill To / Buyer GSTIN over Ship To GSTIN, and uses Ship To only if primary absent', () => {
    const primaryBuyer = makeSyntheticGstin('29', 'SYNBP1818H1Z');
    const shipToBuyer = makeSyntheticGstin('24', 'SYNBS2828J1Z');

    const bothText = [
      `Bill To GSTIN: ${primaryBuyer}`,
      `Ship To GSTIN: ${shipToBuyer}`,
    ].join('\n');
    expect(extractInvoiceGstinsFromText(bothText)).toEqual({
      supplierGstin: null,
      buyerGstin: primaryBuyer,
    });

    const shipOnlyText = [
      'Consignee / Ship To:',
      'Warehouse Unit 3',
      `GSTIN: ${shipToBuyer}`,
    ].join('\n');
    expect(extractInvoiceGstinsFromText(shipOnlyText)).toEqual({
      supplierGstin: null,
      buyerGstin: shipToBuyer,
    });
  });
});
