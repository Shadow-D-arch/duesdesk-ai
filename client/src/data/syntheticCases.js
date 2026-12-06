/**
 * Synthetic Demonstration Cases (Phase 1)
 * - Case A: Clean complete chain (₹1,00,000, ₹0 paid)
 * - Case B: Short delivery discrepancy + partial payment (PO/INV ₹2,00,000, Challan ₹1,80,000, Paid ₹50,000)
 * - Case C: Incomplete evidence (missing due date, unclear payment terms, no delivery record)
 */

export function createSyntheticCaseA() {
  return {
    id: 'case-syn-a',
    syntheticTag: 'Synthetic Case A · Clean Match',
    title: 'Sahyadri Industrial Valves · INV-2026-0412',
    buyerName: 'Sahyadri Industrial Valves Pvt. Ltd.',
    buyerEmail: 'accounts@sahyadrivalves.example',
    supplierName: 'Narmada Brass Components',
    invoiceRef: 'INV-2026-0412',
    invoiceDate: '2026-11-10',
    dueDate: '2026-12-03',
    paymentTerms: '23 days from invoice date (PO clause 4)',
    reminderIntervalDays: 7,
    nextFollowUpDate: '2026-12-04',
    status: 'Follow-up required',
    activeStage: 'reconcile',
    poTotalPaise: 10000000, // ₹1,00,000
    invoiceTotalPaise: 10000000,
    deliveryTotalPaise: 10000000,
    documents: [
      {
        id: 'syn-a-po',
        type: 'po',
        code: 'PO-SAH-318',
        title: 'Purchase Order',
        issuer: 'Sahyadri Procurement',
        issuedDate: '2026-11-05',
        fileName: 'PO-SAH-318.pdf',
        extractedAmountPaise: 10000000,
        verified: true,
        inMemoryOnly: true,
        summary: 'Approved order for 50 brass flange assemblies at ₹2,000/unit.',
        evidenceRef: {
          document: 'PO-SAH-318.pdf',
          page: 1,
          sourceText: 'Grand Total: INR 1,00,000.00 | Qty: 50 Nos @ 2,000.00',
        },
      },
      {
        id: 'syn-a-inv',
        type: 'invoice',
        code: 'INV-2026-0412',
        title: 'GST Tax Invoice',
        issuer: 'Narmada Brass Components',
        issuedDate: '2026-11-10',
        fileName: 'INV-2026-0412.pdf',
        extractedAmountPaise: 10000000,
        verified: true,
        inMemoryOnly: true,
        summary: 'Tax invoice matching PO-SAH-318 rate and quantity cleanly.',
        evidenceRef: {
          document: 'INV-2026-0412.pdf',
          page: 1,
          sourceText: 'Invoice Total ₹1,00,000 | Due Date: 03 Dec 2026',
        },
      },
      {
        id: 'syn-a-challan',
        type: 'challan',
        code: 'LR-4410',
        title: 'Delivery Challan / POD',
        issuer: 'Western Cargo Carriers',
        issuedDate: '2026-11-11',
        fileName: 'LR-4410-POD.png',
        extractedAmountPaise: 10000000,
        verified: true,
        inMemoryOnly: true,
        summary: 'Signed store gate seal confirms all 50 units received intact.',
        evidenceRef: {
          document: 'LR-4410-POD.png',
          page: 1,
          sourceText: 'Received 50/50 pcs in good condition — Store Seal 11 Nov 2026',
        },
      },
    ],
    extractedFields: [
      {
        id: 'syn-a-f1',
        docId: 'syn-a-po',
        label: 'PO Authorized Value',
        value: '₹1,00,000',
        confidence: 'high',
        needsReview: false,
        confirmed: true,
        evidenceRef: {
          document: 'PO-SAH-318.pdf',
          page: 1,
          sourceText: 'Total Order Value: INR 1,00,000',
        },
      },
      {
        id: 'syn-a-f2',
        docId: 'syn-a-inv',
        label: 'Invoice Due Date',
        value: '2026-12-03',
        confidence: 'high',
        needsReview: false,
        confirmed: true,
        evidenceRef: {
          document: 'INV-2026-0412.pdf',
          page: 1,
          sourceText: 'Payment Due By: 03 Dec 2026',
        },
      },
      {
        id: 'syn-a-f3',
        docId: 'syn-a-challan',
        label: 'Delivered Quantity',
        value: '50 of 50 units (₹1,00,000)',
        confidence: 'high',
        needsReview: false,
        confirmed: true,
        evidenceRef: {
          document: 'LR-4410-POD.png',
          page: 1,
          sourceText: '50 units certified received without shortage',
        },
      },
    ],
    payments: [],
    discrepancies: [],
    reminderDraft:
      'Dear Accounts Team at Sahyadri Industrial Valves Pvt. Ltd.,\n\nThis is a polite payment follow-up referencing Purchase Order PO-SAH-318 and GST Invoice INV-2026-0412 (₹1,00,000), delivered per signed Challan LR-4410 (50/50 units).\n\nThe calculated invoice balance of ₹1,00,000 fell due on 2026-12-03. Please share remittance confirmation or UTR reference once processed.\n\nRegards,\nNarmada Brass Components',
    draftApproved: false,
    timeline: [
      {
        id: 'syn-a-t1',
        timestamp: '2026-11-11T16:40:00.000Z',
        type: 'evidence',
        description: 'Sample PO, GST Invoice, and signed Challan LR-4410 linked cleanly.',
      },
      {
        id: 'syn-a-t2',
        timestamp: '2026-12-04T09:00:00.000Z',
        type: 'reminder',
        description: 'Follow-up scheduled after agreed due date 2026-12-03 passed with ₹0 recorded paid.',
      },
    ],
  };
}

export function createSyntheticCaseB() {
  return {
    id: 'case-syn-b',
    syntheticTag: 'Synthetic Case B · Delivery Discrepancy',
    title: 'Kaveri Precision Castings · INV-2026-0814',
    buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
    buyerEmail: 'ap@kaveriprecision.example',
    supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
    invoiceRef: 'INV-2026-0814',
    invoiceDate: '2026-11-06',
    dueDate: '2026-11-30',
    paymentTerms: '30 days net from invoice date',
    reminderIntervalDays: 5,
    nextFollowUpDate: '2026-12-05',
    status: 'Under review',
    activeStage: 'reconcile',
    poTotalPaise: 20000000, // ₹2,00,000
    invoiceTotalPaise: 20000000, // ₹2,00,000
    deliveryTotalPaise: 18000000, // ₹1,80,000
    documents: [
      {
        id: 'syn-b-po',
        type: 'po',
        code: 'PO-2026-409',
        title: 'Purchase Order',
        issuer: 'Kaveri Procurement Desk',
        issuedDate: '2026-11-02',
        fileName: 'PO-2026-409.pdf',
        extractedAmountPaise: 20000000,
        verified: true,
        inMemoryOnly: true,
        summary: 'Authorizes 100 CNC-machined housings @ ₹2,000/unit (₹2,00,000).',
        evidenceRef: {
          document: 'PO-2026-409.pdf',
          page: 1,
          sourceText: 'Qty: 100 pcs @ INR 2,000 = INR 2,00,000 | 30 days net',
        },
      },
      {
        id: 'syn-b-inv',
        type: 'invoice',
        code: 'INV-2026-0814',
        title: 'GST Tax Invoice',
        issuer: 'Vindhya Alloy Forgings Pvt. Ltd.',
        issuedDate: '2026-11-06',
        fileName: 'INV-2026-0814.pdf',
        extractedAmountPaise: 20000000,
        verified: true,
        inMemoryOnly: true,
        summary: 'Billed full 100 units (₹2,00,000) citing PO-2026-409.',
        evidenceRef: {
          document: 'INV-2026-0814.pdf',
          page: 1,
          sourceText: 'Taxable + GST Total: ₹2,00,000.00 | Ref: PO-2026-409',
        },
      },
      {
        id: 'syn-b-challan',
        type: 'challan',
        code: 'LR-8821',
        title: 'Delivery Challan / POD',
        issuer: 'Deccan Freight Logistics',
        issuedDate: '2026-11-07',
        fileName: 'LR-8821-GateStamp.jpg',
        extractedAmountPaise: 18000000,
        verified: false,
        inMemoryOnly: true,
        summary: 'Consignee gate register notes 90 of 100 units accepted (₹1,80,000 value; 10-unit variance).',
        evidenceRef: {
          document: 'LR-8821-GateStamp.jpg',
          page: 1,
          sourceText: 'Gate Reg Stamp: Accepted 90 units only. 10 units short / unverified.',
        },
      },
      {
        id: 'syn-b-pay',
        type: 'payment_proof',
        code: 'UTR-904821',
        title: 'Payment Proof',
        issuer: 'HDFC NEFT Advice',
        issuedDate: '2026-11-25',
        fileName: 'HDFC-UTR-904821.pdf',
        extractedAmountPaise: 5000000,
        verified: true,
        inMemoryOnly: true,
        summary: 'Verified partial NEFT settlement of ₹50,000 against INV-2026-0814.',
        evidenceRef: {
          document: 'HDFC-UTR-904821.pdf',
          page: 1,
          sourceText: 'NEFT CR UTR-904821 INR 50,000.00 Ref INV-2026-0814',
        },
      },
      {
        id: 'syn-b-corr',
        type: 'correspondence',
        code: 'MSG-0912',
        title: 'Buyer Correspondence',
        issuer: 'Kaveri Accounts Payable',
        issuedDate: '2026-11-27',
        fileName: 'Kaveri-AP-Thread.pdf',
        extractedAmountPaise: null,
        verified: true,
        inMemoryOnly: true,
        summary: 'Buyer confirms 90 units logged at gate and requests POD clarification on 10 units.',
        evidenceRef: {
          document: 'Kaveri-AP-Thread.pdf',
          page: 1,
          sourceText: 'Gate sheet reflects 90 units per LR-8821; holding balance pending missing 10-unit POD.',
        },
      },
    ],
    extractedFields: [
      {
        id: 'syn-b-f1',
        docId: 'syn-b-po',
        label: 'Purchase Order Baseline',
        value: '₹2,00,000 (100 units)',
        confidence: 'high',
        needsReview: false,
        confirmed: true,
        evidenceRef: {
          document: 'PO-2026-409.pdf',
          page: 1,
          sourceText: '100 pcs @ ₹2,000 = ₹2,00,000',
        },
      },
      {
        id: 'syn-b-f2',
        docId: 'syn-b-inv',
        label: 'Invoice Billed Amount',
        value: '₹2,00,000',
        confidence: 'high',
        needsReview: false,
        confirmed: true,
        evidenceRef: {
          document: 'INV-2026-0814.pdf',
          page: 1,
          sourceText: 'Invoice Total: INR 2,00,000.00',
        },
      },
      {
        id: 'syn-b-f3',
        docId: 'syn-b-challan',
        label: 'Accepted Delivery Value',
        value: '₹1,80,000 (90 of 100 units)',
        confidence: 'medium',
        needsReview: true,
        reviewReason: 'Gate stamp indicates 10-unit shortage (₹20,000 variance vs invoice).',
        confirmed: false,
        evidenceRef: {
          document: 'LR-8821-GateStamp.jpg',
          page: 1,
          sourceText: 'Handwritten remark: 90 received, 10 units pending verification',
        },
      },
      {
        id: 'syn-b-f4',
        docId: 'syn-b-pay',
        label: 'Partial Remittance Credit',
        value: '₹50,000 (UTR-904821)',
        confidence: 'high',
        needsReview: false,
        confirmed: true,
        evidenceRef: {
          document: 'HDFC-UTR-904821.pdf',
          page: 1,
          sourceText: 'Credited INR 50,000 on 25 Nov 2026',
        },
      },
    ],
    payments: [
      {
        id: 'syn-b-p1',
        reference: 'UTR-904821',
        date: '2026-11-25',
        channel: 'HDFC NEFT',
        amountPaise: 5000000, // ₹50,000
      },
    ],
    discrepancies: [
      {
        id: 'disc-delivery-shortfall',
        decision: 'pending',
        note: '',
      },
    ],
    reminderDraft:
      'Dear Accounts Payable Team at Kaveri Precision Castings Pvt. Ltd.,\n\nThank you for your partial NEFT credit of ₹50,000 (UTR-904821) against GST Invoice INV-2026-0814 (₹2,00,000 under PO-2026-409). The calculated invoice balance stands at ₹1,50,000.\n\nWe note the ₹20,000 delivery quantity variance flagged on Challan LR-8821 (90 of 100 units logged). While our dispatch team verifies signed POD for the remaining 10 units, please consider processing the undisputed delivered balance of ₹1,30,000.\n\nRegards,\nVindhya Alloy Forgings Pvt. Ltd.',
    draftApproved: false,
    timeline: [
      {
        id: 'syn-b-t1',
        timestamp: '2026-11-25T11:20:00.000Z',
        type: 'payment',
        description: 'NEFT credit UTR-904821 for ₹50,000 matched to INV-2026-0814.',
      },
      {
        id: 'syn-b-t2',
        timestamp: '2026-11-27T15:05:00.000Z',
        type: 'discrepancy',
        description: 'Challan LR-8821 shows ₹1,80,000 (90/100 units); ₹20,000 discrepancy isolated for human review.',
      },
    ],
  };
}

export function createSyntheticCaseC() {
  return {
    id: 'case-syn-c',
    syntheticTag: 'Synthetic Case C · Incomplete Evidence',
    title: 'Malabar Timber & Packaging · INV-2026-0592',
    buyerName: 'Malabar Timber & Packaging Co.',
    buyerEmail: 'finance@malabartimber.example',
    supplierName: 'Konkan Fasteners LLP',
    invoiceRef: 'INV-2026-0592',
    invoiceDate: '2026-11-18',
    dueDate: null, // Explicitly NOT guessed!
    paymentTerms: null, // Unclear / missing from source paperwork
    reminderIntervalDays: 7,
    nextFollowUpDate: null,
    status: 'Under review',
    activeStage: 'validate',
    poTotalPaise: 14500000, // ₹1,45,000
    invoiceTotalPaise: 14500000, // ₹1,45,000
    deliveryTotalPaise: null, // Missing delivery record
    documents: [
      {
        id: 'syn-c-po',
        type: 'po',
        code: 'PO-MTR-208',
        title: 'Purchase Order',
        issuer: 'Malabar Procurement',
        issuedDate: '2026-11-14',
        fileName: 'PO-MTR-208.pdf',
        extractedAmountPaise: 14500000,
        verified: true,
        inMemoryOnly: true,
        summary: 'Order total ₹1,45,000; payment term box reads "As mutually discussed".',
        evidenceRef: {
          document: 'PO-MTR-208.pdf',
          page: 1,
          sourceText: 'Order Amount INR 1,45,000 | Credit Terms: As mutually discussed',
        },
      },
      {
        id: 'syn-c-inv',
        type: 'invoice',
        code: 'INV-2026-0592',
        title: 'GST Tax Invoice',
        issuer: 'Konkan Fasteners LLP',
        issuedDate: '2026-11-18',
        fileName: 'INV-2026-0592-scan.png',
        extractedAmountPaise: 14500000,
        verified: false,
        inMemoryOnly: true,
        summary: 'Invoice amount clear (₹1,45,000), but due date box is blank on scan.',
        evidenceRef: {
          document: 'INV-2026-0592-scan.png',
          page: 1,
          sourceText: 'Invoice Total ₹1,45,000 | Due Date: [blank]',
        },
      },
    ],
    extractedFields: [
      {
        id: 'syn-c-f1',
        docId: 'syn-c-inv',
        label: 'Invoice Total',
        value: '₹1,45,000',
        confidence: 'high',
        needsReview: false,
        confirmed: true,
        evidenceRef: {
          document: 'INV-2026-0592-scan.png',
          page: 1,
          sourceText: 'Grand Total: INR 1,45,000.00',
        },
      },
      {
        id: 'syn-c-f2',
        docId: 'syn-c-inv',
        label: 'Invoice Due Date',
        value: null,
        confidence: 'low',
        needsReview: true,
        reviewReason: 'Due date field is blank on invoice scan; DuesDesk never guesses due dates.',
        confirmed: false,
        evidenceRef: {
          document: 'INV-2026-0592-scan.png',
          page: 1,
          sourceText: 'Due Date: [unpopulated field on page 1]',
        },
      },
      {
        id: 'syn-c-f3',
        docId: 'syn-c-po',
        label: 'Payment Credit Terms',
        value: 'As mutually discussed',
        confidence: 'low',
        needsReview: true,
        reviewReason: 'Ambiguous payment clause; explicit credit days require human confirmation.',
        confirmed: false,
        evidenceRef: {
          document: 'PO-MTR-208.pdf',
          page: 1,
          sourceText: 'Credit Terms: As mutually discussed',
        },
      },
    ],
    payments: [],
    discrepancies: [],
    reminderDraft:
      'Dear Finance Team at Malabar Timber & Packaging Co.,\n\nRegarding PO-MTR-208 and GST Invoice INV-2026-0592 (₹1,45,000 dated 2026-11-18), we are reconciling our records prior to settlement.\n\nCould you confirm the signed delivery receipt and agreed payment schedule so we can finalize the calculated balance details accurately?\n\nRegards,\nKonkan Fasteners LLP',
    draftApproved: false,
    timeline: [
      {
        id: 'syn-c-t1',
        timestamp: '2026-11-18T14:15:00.000Z',
        type: 'intake',
        description: 'PO-MTR-208 and INV-2026-0592 uploaded; missing due date & missing delivery record flagged.',
      },
    ],
  };
}

export const SYNTHETIC_CASES = {
  A: createSyntheticCaseA,
  B: createSyntheticCaseB,
  C: createSyntheticCaseC,
};

export function createInitialSeedCases() {
  return [createSyntheticCaseB(), createSyntheticCaseA(), createSyntheticCaseC()];
}
