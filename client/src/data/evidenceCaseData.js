const INR_INT = new Intl.NumberFormat('en-IN');

/**
 * Formats an integer paise amount strictly in Indian rupee grouping (en-IN).
 * Avoids floating-point currency rounding bugs across reconciliation totals.
 */
export function formatINRFromPaise(paise) {
  const safePaise = Number.isFinite(paise) ? Math.round(paise) : 0;
  const sign = safePaise < 0 ? '− ' : '';
  const absRupees = Math.round(Math.abs(safePaise) / 100);
  return `${sign}₹${INR_INT.format(absRupees)}`;
}

export const SYNTHETIC_CASE_META = {
  caseId: 'CASE-KVR-0814',
  supplierName: 'Vindhya Alloy Forgings Pvt. Ltd.',
  buyerName: 'Kaveri Precision Castings Pvt. Ltd.',
  buyerGstin: '29AABCK4812D1Z7',
  creditTermDays: 30,
  overdueDays: 18,
  basePaymentPaise: 5000000, // ₹50,000
  poTotalPaise: 20000000, // ₹2,00,000
  invoiceTotalPaise: 20000000, // ₹2,00,000
  deliveryTotalPaise: 18000000, // ₹1,80,000
  deliveryDiscrepancyPaise: 2000000, // ₹20,000
};

/**
 * Deterministic financial reconciliation calculated strictly from integer paise.
 * Preserves Invoice Outstanding separately from Undisputed Delivered Balance so
 * flagged discrepancies are never silently deducted before human review.
 */
export function computeReconciliation({ extraSimulatedPaymentPaise = 0 } = {}) {
  const poTotalPaise = SYNTHETIC_CASE_META.poTotalPaise;
  const invoiceTotalPaise = SYNTHETIC_CASE_META.invoiceTotalPaise;
  const deliveryTotalPaise = SYNTHETIC_CASE_META.deliveryTotalPaise;
  const paymentReceivedPaise =
    SYNTHETIC_CASE_META.basePaymentPaise + Math.max(0, extraSimulatedPaymentPaise);

  const invoiceOutstandingPaise = Math.max(
    invoiceTotalPaise - paymentReceivedPaise,
    0
  );
  const deliveryDiscrepancyPaise = Math.max(
    invoiceTotalPaise - deliveryTotalPaise,
    0
  );
  const undisputedDeliveredBalancePaise = Math.max(
    deliveryTotalPaise - paymentReceivedPaise,
    0
  );

  return {
    poTotalPaise,
    invoiceTotalPaise,
    deliveryTotalPaise,
    paymentReceivedPaise,
    invoiceOutstandingPaise,
    deliveryDiscrepancyPaise,
    undisputedDeliveredBalancePaise,
  };
}

export const PROCESSING_STAGES = [
  {
    id: 'upload',
    label: 'UPLOAD',
    title: 'Document Intake',
    note: '5 synthetic artifacts staged',
  },
  {
    id: 'extract',
    label: 'EXTRACT',
    title: 'Field Extraction',
    note: 'Amounts, GSTIN & refs mapped',
  },
  {
    id: 'validate',
    label: 'VALIDATE',
    title: 'Schema & Proof',
    note: 'PO & Invoice quantities aligned',
  },
  {
    id: 'reconcile',
    label: 'RECONCILE',
    title: 'Arithmetic Check',
    note: '₹50,000 payment applied deterministically',
  },
  {
    id: 'review',
    label: 'REVIEW',
    title: 'Human Review',
    note: '₹20,000 delivery variance flagged',
  },
];

export const EVIDENCE_DOCUMENTS = [
  {
    id: 'po',
    code: 'PO-2026-409',
    category: 'Purchase Order',
    shortLabel: 'PO · Baseline',
    issuer: 'Kaveri Procurement Desk',
    issuedDate: '02 Nov 2026',
    amountPaise: 20000000,
    keyMetricLabel: '100 units @ ₹2,000',
    status: 'verified',
    statusLabel: 'Verified',
    boardSlot: 'slot-po',
    restAngle: -1.1,
    evidenceRef: 'Page 1 · Clause 3 Rate Schedule (Simulated)',
    summary:
      'Authorized buyer order specifying 100 CNC-machined housings at ₹2,000/unit under 30-day credit terms.',
    fields: [
      { label: 'Authorized Value', value: '₹2,00,000', tone: 'ok' },
      { label: 'Approved Quantity', value: '100 units', tone: 'ok' },
      { label: 'Credit Period', value: '30 days net', tone: 'neutral' },
    ],
    searchTokens: 'purchase order po-2026-409 200000 100 units contract kaveri',
  },
  {
    id: 'invoice',
    code: 'INV-2026-0814',
    category: 'GST Invoice',
    shortLabel: 'Invoice · Claim',
    issuer: 'Vindhya Alloy Forgings',
    issuedDate: '06 Nov 2026',
    amountPaise: 20000000,
    keyMetricLabel: '18 days overdue',
    status: 'verified',
    statusLabel: 'Matches PO',
    boardSlot: 'slot-invoice',
    restAngle: 0.6,
    evidenceRef: 'Page 1 · Tax Summary Block (Simulated)',
    summary:
      'Tax invoice billed for full contracted batch of 100 units. Matches Purchase Order rate and total.',
    fields: [
      { label: 'Billed Total', value: '₹2,00,000', tone: 'ok' },
      { label: 'PO Reference', value: 'PO-2026-409', tone: 'ok' },
      { label: 'Payment Status', value: '18 days past due', tone: 'neutral' },
    ],
    searchTokens: 'gst tax invoice inv-2026-0814 200000 150000 overdue vindhya',
  },
  {
    id: 'payment',
    code: 'UTR-904821',
    category: 'Payment Proof',
    shortLabel: 'NEFT · Receipt',
    issuer: 'HDFC NEFT Advice',
    issuedDate: '25 Nov 2026',
    amountPaise: 5000000,
    keyMetricLabel: 'Part settlement',
    status: 'partial',
    statusLabel: 'Partial Paid',
    boardSlot: 'slot-payment',
    restAngle: 0.9,
    evidenceRef: 'Statement Line 14 · Remittance Ref (Simulated)',
    summary:
      'Verified bank credit of ₹50,000 against INV-2026-0814, leaving ₹1,50,000 invoice balance.',
    fields: [
      { label: 'Credited Value', value: '₹50,000', tone: 'ok' },
      { label: 'Channel', value: 'HDFC NEFT', tone: 'neutral' },
      { label: 'Linked Invoice', value: 'INV-2026-0814', tone: 'ok' },
    ],
    searchTokens: 'payment proof utr-904821 hdfc neft 50000 partial settlement',
  },
  {
    id: 'delivery',
    code: 'LR-8821',
    category: 'Delivery Challan',
    shortLabel: 'Challan · POD',
    issuer: 'Deccan Freight Logistics',
    issuedDate: '07 Nov 2026',
    amountPaise: 18000000,
    keyMetricLabel: '90 of 100 units',
    status: 'review',
    statusLabel: 'Review Required',
    boardSlot: 'slot-delivery',
    restAngle: -0.7,
    evidenceRef: 'Page 1 · Gate Stamp Remarks (Simulated)',
    summary:
      'Consignee gate register certifies 90 units delivered (₹1,80,000 value) — 10 units / ₹20,000 short of invoice.',
    fields: [
      { label: 'Delivered Value', value: '₹1,80,000', tone: 'warn' },
      { label: 'Accepted Quantity', value: '90 of 100 units', tone: 'warn' },
      { label: 'Variance Flag', value: '₹20,000 gap', tone: 'warn' },
    ],
    searchTokens:
      'delivery challan lr-8821 pod lorry receipt 180000 90 units 20000 discrepancy short',
  },
  {
    id: 'correspondence',
    code: 'MSG-0912',
    category: 'Buyer Correspondence',
    shortLabel: 'Email · Dispute Note',
    issuer: 'Kaveri Accounts Payable',
    issuedDate: '27 Nov 2026',
    amountPaise: null,
    keyMetricLabel: 'Holds balance on POD',
    status: 'context',
    statusLabel: 'Context Note',
    boardSlot: 'slot-correspondence',
    restAngle: 0.4,
    evidenceRef: 'Email Thread #2 · Buyer Reply (Simulated)',
    summary:
      'Buyer AP confirms 90 units logged on store gate sheet and requests clarification on 10 missing units before releasing full balance.',
    fields: [
      { label: 'Referenced LR', value: 'LR-8821 (90 units)', tone: 'warn' },
      { label: 'Stated Hold Reason', value: '10 units unverified', tone: 'warn' },
      { label: 'Undisputed Portion', value: 'Acknowledged', tone: 'ok' },
    ],
    searchTokens:
      'buyer correspondence email msg-0912 kaveri accounts gate sheet 90 units pod hold',
  },
];

/**
 * Only evidence-justified case relationships.
 * Geometry anchors map live via ResizeObserver in EvidenceConnections.jsx.
 */
export const EVIDENCE_RELATIONSHIPS = [
  {
    id: 'po-to-invoice',
    fromId: 'po',
    toId: 'invoice',
    fromSide: 'right',
    toSide: 'left',
    shortLabel: 'PO → Invoice',
    pillText: 'Matched ₹2,00,000',
    tone: 'verified',
    title: 'Purchase Order → GST Invoice (Verified Match)',
    detail:
      'PO-2026-409 authorizes 100 units at ₹2,000 (₹2,00,000), matching INV-2026-0814 line total cleanly.',
  },
  {
    id: 'invoice-to-delivery',
    fromId: 'invoice',
    toId: 'delivery',
    fromSide: 'bottom',
    toSide: 'top',
    shortLabel: 'Invoice ↔ Challan',
    pillText: '₹20,000 Discrepancy',
    tone: 'review',
    title: 'Invoice ↔ Delivery Challan (₹20,000 Discrepancy Flagged)',
    detail:
      'INV-2026-0814 bills ₹2,00,000 (100 units), while LR-8821 gate stamp records 90 units delivered (₹1,80,000). The ₹20,000 difference stays flagged for human review and is not auto-deducted.',
  },
  {
    id: 'delivery-to-correspondence',
    fromId: 'delivery',
    toId: 'correspondence',
    fromSide: 'right',
    toSide: 'left',
    shortLabel: 'Challan → Email',
    pillText: 'Supports Hold Note',
    tone: 'context',
    title: 'Delivery Challan → Buyer Correspondence (Aligned Exception Context)',
    detail:
      'Buyer reply MSG-0912 cites LR-8821 gate log of 90 units as the sole reason for holding settlement.',
  },
  {
    id: 'payment-to-invoice',
    fromId: 'payment',
    toId: 'invoice',
    fromSide: 'left',
    toSide: 'right',
    shortLabel: 'Payment → Invoice',
    pillText: 'Part Settlement',
    tone: 'partial',
    title: 'Payment Proof → GST Invoice (Partial Remittance Applied)',
    detail:
      'NEFT UTR-904821 credits ₹50,000 against INV-2026-0814, leaving ₹1,50,000 open invoice balance (₹1,30,000 undisputed delivered balance).',
  },
];
