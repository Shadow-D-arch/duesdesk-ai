export const CASE_STATUSES = [
  'Draft',
  'Documents uploaded',
  'Under review',
  'Awaiting payment',
  'Follow-up required',
  'Partially paid',
  'Paid',
  'Closed',
];

export const WORKSPACE_STAGES = [
  { id: 'upload', label: 'UPLOAD', title: 'Document Intake' },
  { id: 'extract', label: 'EXTRACT', title: 'Field Extraction' },
  { id: 'validate', label: 'VALIDATE', title: 'Evidence Checks' },
  { id: 'reconcile', label: 'RECONCILE', title: 'Reconciliation' },
  { id: 'review', label: 'REVIEW', title: 'Report & Action' },
];

export const DOCUMENT_TYPES = [
  { id: 'po', label: 'Purchase Order' },
  { id: 'invoice', label: 'GST Invoice' },
  { id: 'challan', label: 'Delivery Challan / POD' },
  { id: 'payment_proof', label: 'Payment Proof' },
  { id: 'correspondence', label: 'Buyer Correspondence' },
  { id: 'other_payment_document', label: 'Other Payment Document' },
];

export const UPLOAD_RULES = {
  ALLOWED_MIME_TYPES: ['application/pdf', 'image/png', 'image/jpeg'],
  ALLOWED_EXTENSIONS: ['.pdf', '.png', '.jpg', '.jpeg'],
  MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_FILE_SIZE_LABEL: '10 MB',
};

export const DISCREPANCY_DECISIONS = ['pending', 'confirm', 'dispute', 'ignore'];
