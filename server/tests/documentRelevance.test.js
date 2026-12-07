import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { classifyDocumentRelevance } from '../src/services/documentClassifier.js';

function createDummyPdfBuffer(label = 'Dummy PDF') {
  return Buffer.from(`%PDF-1.4\n% ${label}\n%%EOF`, 'utf8');
}

function buildMockNvidiaFetch(payload) {
  return vi.fn(async () => ({
    ok: true,
    json: async () => ({
      choices: [
        {
          message: {
            content: JSON.stringify(payload),
          },
        },
      ],
    }),
  }));
}

function createTestApp({ rawText, nvidiaPayload }) {
  return createApp({
    disableRateLimit: true,
    envConfig: {
      clientOrigin: 'http://localhost:5173',
      nvidiaApiKey: 'test-key-not-secret',
      nvidiaModel: 'test-model',
      nvidiaBaseUrl: 'https://mock.nvidia.local/v1',
    },
    fetchImpl: buildMockNvidiaFetch(nvidiaPayload),
    extractTextFn: async () =>
      rawText
        ? {
            readable: true,
            tooManyPages: false,
            pageCount: 1,
            rawText,
            pages: [{ page: 1, text: rawText }],
          }
        : {
            readable: false,
            tooManyPages: false,
            pageCount: 1,
            rawText: '',
            pages: [],
          },
  });
}

describe('Document Relevance Validation & Classification Pipeline', () => {
  it('classifies genuine Invoice, Purchase Order, Delivery Challan, Payment Receipt, and Buyer Email as Relevant', async () => {
    const cases = [
      {
        fileName: 'doc1.pdf',
        rawText:
          'GST TAX INVOICE\nInvoice Number: INV-2026-101\nGSTIN: 29ABCDE1234F1Z5\nInvoice Total Amount: INR 1,25,000.00\nDue Date: 2026-12-20',
        nvidiaPayload: {
          documentType: 'invoice',
          relevanceStatus: 'relevant',
          confidenceScore: 0.98,
          classificationReason: 'GST tax invoice with invoice number and payable total.',
          supportingEvidence: ['GST TAX INVOICE', 'Invoice Number: INV-2026-101'],
          documentCode: 'INV-2026-101',
          title: 'GST Tax Invoice',
          issuer: 'Apex Alloys Pvt. Ltd.',
          buyerName: 'Kaveri Castings Pvt. Ltd.',
          issuedDate: '2026-11-20',
          dueDate: '2026-12-20',
          paymentTerms: '30 days',
          primaryAmountText: '1,25,000.00',
          paymentReference: null,
          summary: 'Invoice INV-2026-101 for INR 1,25,000.00',
          fields: [
            {
              key: 'primary_amount',
              label: 'Invoice Total',
              value: 'INR 1,25,000.00',
              confidence: 'high',
              reviewRequired: false,
              evidence: {
                field: 'primaryAmountText',
                page: 1,
                sourceText: 'Invoice Total Amount: INR 1,25,000.00',
              },
            },
          ],
        },
        expectedMappedType: 'invoice',
      },
      {
        fileName: 'doc2.pdf',
        rawText:
          'PURCHASE ORDER\nPO Number: PO-2026-22\nVendor Code: V-88\nPO Total Amount: INR 1,25,000.00',
        nvidiaPayload: {
          documentType: 'purchase_order',
          relevanceStatus: 'relevant',
          confidenceScore: 0.96,
          classificationReason: 'Authorized buyer purchase order.',
          supportingEvidence: ['PURCHASE ORDER', 'PO Number: PO-2026-22'],
          documentCode: 'PO-2026-22',
          title: 'Purchase Order',
          issuer: 'Kaveri Castings Pvt. Ltd.',
          buyerName: 'Kaveri Castings Pvt. Ltd.',
          issuedDate: '2026-11-01',
          dueDate: null,
          paymentTerms: 'Net 30',
          primaryAmountText: '1,25,000.00',
          paymentReference: null,
          summary: 'PO-2026-22 authorized for INR 1,25,000.00',
          fields: [
            {
              key: 'primary_amount',
              label: 'PO Amount',
              value: 'INR 1,25,000.00',
              confidence: 'high',
              reviewRequired: false,
              evidence: {
                field: 'primaryAmountText',
                page: 1,
                sourceText: 'PO Total Amount: INR 1,25,000.00',
              },
            },
          ],
        },
        expectedMappedType: 'po',
      },
      {
        fileName: 'doc3.pdf',
        rawText:
          'DELIVERY CHALLAN / POD\nChallan Number: LR-404\nE-Way Bill: EWB-1190\nAccepted Delivery Amount: INR 1,25,000.00',
        nvidiaPayload: {
          documentType: 'delivery_challan',
          relevanceStatus: 'relevant',
          confidenceScore: 0.94,
          classificationReason: 'Signed delivery challan / POD.',
          supportingEvidence: ['DELIVERY CHALLAN / POD'],
          documentCode: 'LR-404',
          title: 'Delivery Challan',
          issuer: 'Deccan Logistics',
          buyerName: 'Kaveri Castings Pvt. Ltd.',
          issuedDate: '2026-11-05',
          dueDate: null,
          paymentTerms: null,
          primaryAmountText: '1,25,000.00',
          paymentReference: null,
          summary: 'Delivery challan LR-404',
          fields: [
            {
              key: 'primary_amount',
              label: 'Accepted Delivery Value',
              value: 'INR 1,25,000.00',
              confidence: 'high',
              reviewRequired: false,
              evidence: {
                field: 'primaryAmountText',
                page: 1,
                sourceText: 'Accepted Delivery Amount: INR 1,25,000.00',
              },
            },
          ],
        },
        expectedMappedType: 'challan',
      },
      {
        fileName: 'doc4.pdf',
        rawText:
          'PAYMENT RECEIPT / ADVICE\nPayment Reference: UTR-778899\nNEFT Paid Amount: INR 50,000.00',
        nvidiaPayload: {
          documentType: 'payment_proof',
          relevanceStatus: 'relevant',
          confidenceScore: 0.97,
          classificationReason: 'Bank UTR payment receipt.',
          supportingEvidence: ['PAYMENT RECEIPT / ADVICE', 'Payment Reference: UTR-778899'],
          documentCode: 'UTR-778899',
          title: 'Payment Receipt',
          issuer: 'Kaveri Castings Pvt. Ltd.',
          buyerName: 'Kaveri Castings Pvt. Ltd.',
          issuedDate: '2026-11-28',
          dueDate: null,
          paymentTerms: null,
          primaryAmountText: '50,000.00',
          paymentReference: 'UTR-778899',
          summary: 'NEFT credit INR 50,000.00',
          fields: [
            {
              key: 'primary_amount',
              label: 'Paid Amount',
              value: 'INR 50,000.00',
              confidence: 'high',
              reviewRequired: false,
              evidence: {
                field: 'primaryAmountText',
                page: 1,
                sourceText: 'NEFT Paid Amount: INR 50,000.00',
              },
            },
          ],
        },
        expectedMappedType: 'payment_proof',
      },
      {
        fileName: 'doc5.pdf',
        rawText:
          'Subject: Re: Delayed payment for Invoice INV-2026-101\nDear Supplier, Our accounts payable team will release payment of INR 75,000.00 by 15 Dec.',
        nvidiaPayload: {
          documentType: 'buyer_correspondence',
          relevanceStatus: 'relevant',
          confidenceScore: 0.89,
          classificationReason: 'Email discussing overdue invoice settlement.',
          supportingEvidence: ['Subject: Re: Delayed payment for Invoice INV-2026-101'],
          documentCode: 'MAIL-01',
          title: 'Buyer Payment Email',
          issuer: 'Accounts Payable',
          buyerName: 'Kaveri Castings Pvt. Ltd.',
          issuedDate: '2026-12-01',
          dueDate: null,
          paymentTerms: null,
          primaryAmountText: '75,000.00',
          paymentReference: null,
          summary: 'Buyer confirmed delayed payment schedule.',
          fields: [
            {
              key: 'primary_amount',
              label: 'Promised Payment Amount',
              value: 'INR 75,000.00',
              confidence: 'high',
              reviewRequired: false,
              evidence: {
                field: 'primaryAmountText',
                page: 1,
                sourceText: 'release payment of INR 75,000.00 by 15 Dec.',
              },
            },
          ],
        },
        expectedMappedType: 'correspondence',
      },
    ];

    for (const tc of cases) {
      const app = createTestApp({ rawText: tc.rawText, nvidiaPayload: tc.nvidiaPayload });
      const res = await request(app)
        .post('/api/documents/extract')
        .attach('files', createDummyPdfBuffer(tc.fileName), {
          filename: tc.fileName,
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(200);
      const doc = res.body.documents[0];
      expect(doc.relevanceStatus).toBe('relevant');
      expect(doc.classification.relevance_status).toBe('relevant');
      expect(doc.mappedType).toBe(tc.expectedMappedType);
      expect(doc.status).toBe('extracted');
      expect(doc.verified).toBe(true);
      expect(doc.fields.some((f) => f.status === 'evidence_verified')).toBe(true);
    }
  });

  it('rejects a College Marksheet as Irrelevant (never Evidence Verified), even if misnamed invoice.pdf or falsely tagged invoice by AI', async () => {
    const marksheetText = [
      'VISVESVARAYA TECHNOLOGICAL UNIVERSITY',
      'STATEMENT OF MARKS — B.TECH SEMESTER IV',
      'Roll No: 1VT21CS045 | Enrollment No: VTU2021045',
      'Subject Code: 21CS42 | Data Structures | Marks Obtained: 88 | Maximum Marks: 100',
      'SGPA: 8.95 | CGPA: 8.72 | Result: PASS',
    ].join('\n');

    // Simulate worst-case misclassified AI response claiming this marksheet is a verified invoice!
    const adversarialAiPayload = {
      documentType: 'invoice',
      relevanceStatus: 'relevant',
      confidenceScore: 0.91,
      classificationReason: 'Claimed invoice',
      documentCode: '1VT21CS045',
      title: 'Statement of Marks',
      issuer: 'University',
      buyerName: null,
      issuedDate: null,
      dueDate: null,
      paymentTerms: null,
      primaryAmountText: '88',
      paymentReference: null,
      summary: 'Marks summary',
      fields: [
        {
          key: 'primary_amount',
          label: 'Invoice Total',
          value: '88',
          confidence: 'high',
          reviewRequired: false,
          evidence: {
            field: 'primaryAmountText',
            page: 1,
            sourceText: 'Marks Obtained: 88',
          },
        },
      ],
    };

    const app = createTestApp({ rawText: marksheetText, nvidiaPayload: adversarialAiPayload });
    const res = await request(app)
      .post('/api/documents/extract')
      // Spoofed filename should NEVER trick relevance validation!
      .attach('files', createDummyPdfBuffer('marksheet'), {
        filename: 'invoice.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(200);
    const doc = res.body.documents[0];
    expect(doc.status).toBe('irrelevant');
    expect(doc.relevanceStatus).toBe('irrelevant');
    expect(doc.documentType).toBe('irrelevant_document');
    expect(doc.mappedType).toBe('irrelevant');
    expect(doc.verified).toBe(false);
    expect(doc.extractedAmountPaise).toBeNull();
    expect(doc.fields).toEqual([]);
    expect(doc.classification.relevance_status).toBe('irrelevant');
    expect(doc.classification.document_type).toBe('irrelevant_document');
    expect(doc.supportedCategories).toContain('Invoice');
  });

  it('rejects a Random Unrelated PDF (e.g. pathology lab report or boarding pass) cleanly', async () => {
    const labReportText = [
      'CITY DIAGNOSTIC CENTRE — PATHOLOGY REPORT',
      'Patient ID: P-9942 | Referring Doctor: Dr. Rao',
      'Hemoglobin: 14.2 g/dL | RBC Count: 4.9 million/uL | Blood Group: O+',
    ].join('\n');

    const aiPayload = {
      documentType: 'irrelevant_document',
      relevanceStatus: 'irrelevant',
      confidenceScore: 0.96,
      classificationReason: 'Medical laboratory report unrelated to B2B payment recovery.',
      supportingEvidence: ['CITY DIAGNOSTIC CENTRE — PATHOLOGY REPORT'],
      documentCode: null,
      title: 'Pathology Report',
      issuer: null,
      buyerName: null,
      issuedDate: null,
      dueDate: null,
      paymentTerms: null,
      primaryAmountText: null,
      paymentReference: null,
      summary: 'Medical pathology report.',
      fields: [],
    };

    const app = createTestApp({ rawText: labReportText, nvidiaPayload: aiPayload });
    const res = await request(app)
      .post('/api/documents/extract')
      .attach('files', createDummyPdfBuffer('lab-report'), {
        filename: 'report.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(200);
    const doc = res.body.documents[0];
    expect(doc.status).toBe('irrelevant');
    expect(doc.relevanceStatus).toBe('irrelevant');
    expect(doc.verified).toBe(false);
    expect(doc.fields).toEqual([]);
  });

  it('handles Empty/Unreadable PDFs safely as uncertain / extraction review required', async () => {
    const app = createTestApp({ rawText: '', nvidiaPayload: {} });
    const res = await request(app)
      .post('/api/documents/extract')
      .attach('files', createDummyPdfBuffer('empty-text'), {
        filename: 'scanned.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(200);
    const doc = res.body.documents[0];
    expect(doc.status).toBe('unreadable_needs_manual_entry');
    expect(doc.relevanceStatus).toBe('uncertain');
    expect(doc.verified).toBe(false);
    expect(doc.classification.relevance_status).toBe('uncertain');
  });

  it('flags Ambiguous Business Documents for manual review and blocks evidence_verified', async () => {
    const ambiguousText =
      'INTERNAL MEMO — QUARTERLY OPS SYNC\nDiscussed warehouse staffing and safety checklist for December.\nFollow up with regional managers next Friday.';

    const aiPayload = {
      documentType: 'uncertain',
      relevanceStatus: 'uncertain',
      confidenceScore: 0.42,
      classificationReason: 'General internal memo without invoice, order, delivery, or payment details.',
      supportingEvidence: ['INTERNAL MEMO — QUARTERLY OPS SYNC'],
      documentCode: 'MEMO-DEC',
      title: 'Quarterly Ops Sync',
      issuer: 'Operations',
      buyerName: null,
      issuedDate: '2026-12-02',
      dueDate: null,
      paymentTerms: null,
      primaryAmountText: null,
      paymentReference: null,
      summary: 'Operations memo without clear billing figures.',
      fields: [
        {
          key: 'summary_note',
          label: 'Memo Topic',
          value: 'Warehouse staffing checklist',
          confidence: 'low',
          reviewRequired: true,
          evidence: {
            field: 'summary',
            page: 1,
            sourceText: 'Discussed warehouse staffing and safety checklist for December.',
          },
        },
      ],
    };

    const app = createTestApp({ rawText: ambiguousText, nvidiaPayload: aiPayload });
    const res = await request(app)
      .post('/api/documents/extract')
      .attach('files', createDummyPdfBuffer('ambiguous'), {
        filename: 'memo.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(200);
    const doc = res.body.documents[0];
    expect(doc.status).toBe('uncertain_needs_review');
    expect(doc.relevanceStatus).toBe('uncertain');
    expect(doc.mappedType).toBe('uncertain');
    expect(doc.verified).toBe(false);
    expect(doc.extractedAmountPaise).toBeNull();
    expect(doc.fields.every((f) => f.status === 'needs_review' && f.needsReview === true)).toBe(true);
    expect(doc.fields.some((f) => f.status === 'evidence_verified')).toBe(false);
  });

  it('does not rely on filenames in classifyDocumentRelevance and preserves legitimate B2B invoices sold to a College', () => {
    const realCollegeSupplyInvoice = classifyDocumentRelevance({
      redactedPages: [
        {
          page: 1,
          text: 'GST TAX INVOICE\nInvoice Number: INV-505\nGSTIN: 29ABCDE1234F1Z5\nBill To: St. Joseph College of Engineering\nCGST 9%: INR 4,500.00 | SGST 9%: INR 4,500.00\nInvoice Total Amount: INR 59,000.00',
        },
      ],
      combinedRedactedText:
        'GST TAX INVOICE\nInvoice Number: INV-505\nGSTIN: 29ABCDE1234F1Z5\nBill To: St. Joseph College of Engineering\nCGST 9%: INR 4,500.00 | SGST 9%: INR 4,500.00\nInvoice Total Amount: INR 59,000.00',
      modelOutput: {
        documentType: 'invoice',
        relevanceStatus: 'relevant',
        confidenceScore: 0.95,
      },
    });

    expect(realCollegeSupplyInvoice.relevance_status).toBe('relevant');
    expect(realCollegeSupplyInvoice.document_type).toBe('invoice');
  });
});
