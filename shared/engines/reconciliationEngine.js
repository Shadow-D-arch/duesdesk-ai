import {
  isRelevantDocumentRecord,
  isUncertainDocumentRecord,
} from '../constants/documentRelevance.js';
import { calculateCaseFinancials } from './calculationEngine.js';

function getDocByType(documents, type) {
  return (documents || []).find((d) => d.type === type) || null;
}

/**
 * Reconciles PO vs Invoice, Invoice vs Delivery Challan, and Invoice vs Payments.
 * Filters out irrelevant/uncertain documents so unverified uploads never enter financial math.
 * Flags missing due dates / terms cleanly without fabricating dates.
 * Preserves existing human decisions on matching discrepancy IDs.
 */
export function reconcileCaseDocuments(caseRecord) {
  const allDocs = caseRecord.documents || [];
  const docs = allDocs.filter(isRelevantDocumentRecord);
  const excludedDocIds = new Set(
    allDocs.filter((d) => !isRelevantDocumentRecord(d)).map((d) => d.id)
  );
  const payments = (caseRecord.payments || []).filter(
    (p) => !p?.docId || !excludedDocIds.has(p.docId)
  );
  const priorDecisions = new Map(
    (caseRecord.discrepancies || []).map((d) => [d.id, { decision: d.decision, note: d.note || '' }])
  );

  const poDoc = getDocByType(docs, 'po');
  const invoiceDoc = getDocByType(docs, 'invoice');
  const challanDoc = getDocByType(docs, 'challan');

  const poTotalPaise = poDoc?.extractedAmountPaise ?? caseRecord.poTotalPaise ?? null;
  const invoiceTotalPaise = invoiceDoc?.extractedAmountPaise ?? caseRecord.invoiceTotalPaise ?? null;
  const deliveryTotalPaise = challanDoc?.extractedAmountPaise ?? caseRecord.deliveryTotalPaise ?? null;

  const checks = [];
  const rawDiscrepancies = [];

  // 1. PO vs Invoice
  if (poTotalPaise !== null && invoiceTotalPaise !== null) {
    if (poTotalPaise === invoiceTotalPaise) {
      checks.push({
        id: 'po-vs-invoice',
        pair: 'PO vs Invoice',
        status: 'matched',
        summary: 'Invoice billed total matches authorized Purchase Order value.',
      });
    } else {
      const diff = Math.abs(invoiceTotalPaise - poTotalPaise);
      checks.push({
        id: 'po-vs-invoice',
        pair: 'PO vs Invoice',
        status: 'mismatch',
        summary: `Invoice differs from Purchase Order by ${diff} paise.`,
      });
      rawDiscrepancies.push({
        id: 'disc-po-invoice-mismatch',
        pair: 'PO vs Invoice',
        severity: 'high',
        variancePaise: diff,
        title: 'Purchase Order vs Invoice Amount Mismatch',
        detail: 'Billed invoice total does not match the authorized PO baseline.',
      });
    }
  } else {
    checks.push({
      id: 'po-vs-invoice',
      pair: 'PO vs Invoice',
      status: 'incomplete',
      summary: 'Purchase Order or GST Invoice total is missing or needs review.',
    });
  }

  // 2. Invoice vs Delivery Challan
  if (invoiceTotalPaise !== null && deliveryTotalPaise !== null) {
    if (deliveryTotalPaise < invoiceTotalPaise) {
      const diff = invoiceTotalPaise - deliveryTotalPaise;
      checks.push({
        id: 'invoice-vs-challan',
        pair: 'Invoice vs Delivery Challan',
        status: 'discrepancy',
        summary: 'Delivered quantity/value on gate challan is lower than invoiced total. Never auto-deducted.',
      });
      rawDiscrepancies.push({
        id: 'disc-delivery-shortfall',
        pair: 'Invoice vs Delivery Challan',
        severity: 'high',
        variancePaise: diff,
        title: 'Short Delivery Reported on Challan',
        detail: 'Signed delivery proof establishes less value than billed on invoice. Preserved separately for human review.',
      });
    } else if (deliveryTotalPaise === invoiceTotalPaise) {
      checks.push({
        id: 'invoice-vs-challan',
        pair: 'Invoice vs Delivery Challan',
        status: 'matched',
        summary: 'Delivery proof aligns with full billed invoice value.',
      });
    } else {
      checks.push({
        id: 'invoice-vs-challan',
        pair: 'Invoice vs Delivery Challan',
        status: 'discrepancy',
        summary: 'Delivery record value exceeds billed invoice amount; verify unit count.',
      });
      rawDiscrepancies.push({
        id: 'disc-delivery-excess',
        pair: 'Invoice vs Delivery Challan',
        severity: 'medium',
        variancePaise: deliveryTotalPaise - invoiceTotalPaise,
        title: 'Delivered Value Exceeds Invoice',
        detail: 'Delivered evidence exceeds invoice total; requires billing confirmation.',
      });
    }
  } else {
    checks.push({
      id: 'invoice-vs-challan',
      pair: 'Invoice vs Delivery Challan',
      status: 'missing',
      summary: 'No verified delivery challan / POD present; undisputed delivered balance withheld.',
    });
    rawDiscrepancies.push({
      id: 'disc-missing-delivery',
      pair: 'Invoice vs Delivery Challan',
      severity: 'high',
      variancePaise: 0,
      title: 'Missing Delivery Record / POD',
      detail: 'Delivery proof has not been supplied or extracted. Informational delivered balance cannot be established.',
    });
  }

  // 3. Invoice vs Payments
  const baseFin = calculateCaseFinancials({
    poTotalPaise,
    invoiceTotalPaise,
    deliveryTotalPaise,
    payments,
    discrepancies: [],
  });

  if (baseFin.isOverpaid) {
    checks.push({
      id: 'invoice-vs-payments',
      pair: 'Invoice vs Payments',
      status: 'overpaid',
      summary: 'Recorded payments exceed invoice total; balance clamped at ₹0 and overpayment flagged.',
    });
    rawDiscrepancies.push({
      id: 'disc-overpayment',
      pair: 'Invoice vs Payments',
      severity: 'medium',
      variancePaise: baseFin.overpaymentPaise,
      title: 'Overpayment Recorded Beyond Invoice Total',
      detail: 'Verified receipts exceed invoice total; check advance allocation or refund credit.',
    });
  } else if (baseFin.totalPaidPaise > 0) {
    checks.push({
      id: 'invoice-vs-payments',
      pair: 'Invoice vs Payments',
      status: baseFin.invoiceBalanceClaimedPaise === 0 ? 'settled' : 'partial',
      summary:
        baseFin.invoiceBalanceClaimedPaise === 0
          ? 'Payments settle 100% of invoiced amount.'
          : 'Partial payment credited deterministically against invoice balance.',
    });
  } else {
    checks.push({
      id: 'invoice-vs-payments',
      pair: 'Invoice vs Payments',
      status: 'unpaid',
      summary: 'No verified payment credits applied against invoice yet.',
    });
  }

  // 4. Terms & Due Date Check (no guessing!)
  if (!caseRecord.dueDate) {
    rawDiscrepancies.push({
      id: 'disc-missing-due-date',
      pair: 'Invoice Terms Validation',
      severity: 'medium',
      variancePaise: 0,
      title: 'Missing Due Date (Needs Review)',
      detail: 'Due date could not be established cleanly from documents and is never guessed.',
    });
  }

  const discrepancies = rawDiscrepancies.map((d) => {
    const saved = priorDecisions.get(d.id);
    return {
      ...d,
      decision: saved?.decision || 'pending',
      note: saved?.note || '',
    };
  });

  const financials = calculateCaseFinancials({
    poTotalPaise,
    invoiceTotalPaise,
    deliveryTotalPaise,
    payments,
    discrepancies,
  });

  const hasOpenDiscrepancy = discrepancies.some(
    (d) => d.decision === 'pending' || d.decision === 'dispute' || d.variancePaise > 0
  );
  const hasNeedsReviewField = (caseRecord.extractedFields || []).some(
    (f) => f.needsReview && !f.confirmed
  );
  const hasUncertainDoc = allDocs.some(isUncertainDocumentRecord);

  let recommendedStatus = caseRecord.status || 'Draft';
  if (caseRecord.status === 'Closed') {
    recommendedStatus = 'Closed';
  } else if (
    financials.invoiceBalanceClaimedPaise === 0 &&
    !financials.isOverpaid &&
    !hasOpenDiscrepancy &&
    !hasUncertainDoc
  ) {
    recommendedStatus = 'Paid';
  } else if (hasOpenDiscrepancy || hasNeedsReviewField || hasUncertainDoc) {
    recommendedStatus = 'Under review';
  } else if (financials.totalPaidPaise > 0) {
    recommendedStatus = 'Partially paid';
  } else if (docs.length > 0) {
    recommendedStatus = 'Awaiting payment';
  }

  return {
    checks,
    discrepancies,
    financials,
    recommendedStatus,
  };
}
