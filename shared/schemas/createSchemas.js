import {
  CASE_STATUSES,
  DISCREPANCY_DECISIONS,
  DOCUMENT_TYPES,
  UPLOAD_RULES,
} from '../constants/caseStatuses.js';

/**
 * Dependency-injected Zod schema factory so shared domain validation
 * works identically in browser Vite builds and Express backend handlers.
 */
export function createSchemas(z) {
  const docTypeIds = DOCUMENT_TYPES.map((d) => d.id);

  const EvidenceRefSchema = z.object({
    document: z.string().min(1),
    page: z.number().int().positive(),
    sourceText: z.string().min(1),
  });

  const DocumentSchema = z.object({
    id: z.string().min(1),
    type: z.enum(docTypeIds),
    code: z.string().min(1),
    title: z.string().min(1),
    issuer: z.string().min(1),
    issuedDate: z.string().nullable(),
    fileName: z.string().min(1),
    mimeType: z.enum(UPLOAD_RULES.ALLOWED_MIME_TYPES).optional(),
    sizeBytes: z
      .number()
      .int()
      .nonnegative()
      .max(UPLOAD_RULES.MAX_FILE_SIZE_BYTES)
      .optional(),
    extractedAmountPaise: z.number().int().nonnegative().nullable(),
    verified: z.boolean(),
    inMemoryOnly: z.boolean().default(true),
    summary: z.string().min(1),
    evidenceRef: EvidenceRefSchema,
  });

  const ExtractedFieldSchema = z.object({
    id: z.string().min(1),
    docId: z.string().min(1),
    label: z.string().min(1),
    value: z.string().nullable(),
    confidence: z.enum(['high', 'medium', 'low']),
    needsReview: z.boolean(),
    reviewReason: z.string().optional(),
    confirmed: z.boolean(),
    evidenceRef: EvidenceRefSchema,
  });

  const PaymentRecordSchema = z.object({
    id: z.string().min(1),
    reference: z.string().min(1, 'Payment reference is required'),
    date: z.string().min(1, 'Payment date is required'),
    channel: z.string().min(1),
    amountPaise: z.number().int().positive('Payment amount must be greater than zero'),
  });

  const HumanDecisionSchema = z.object({
    discrepancyId: z.string().min(1),
    decision: z.enum(DISCREPANCY_DECISIONS),
    note: z.string().max(400).optional(),
  });

  const TimelineEventSchema = z.object({
    id: z.string().min(1),
    timestamp: z.string().min(1),
    type: z.string().min(1),
    description: z.string().min(1),
  });

  const CreateCaseInputSchema = z.object({
    buyerName: z.string().trim().min(2, 'Buyer company name is required'),
    buyerEmail: z
      .string()
      .trim()
      .email('Valid buyer contact email is required')
      .optional()
      .or(z.literal(''))
      .nullable(),
    supplierName: z.string().trim().min(2, 'Supplier company name is required'),
    invoiceRef: z.string().trim().min(2, 'Invoice reference is required'),
    invoiceAmountPaise: z
      .number()
      .int()
      .positive('Invoice amount must be positive integer paise'),
    invoiceDate: z.string().trim().optional().nullable(),
    dueDate: z.string().trim().optional().nullable(),
    reminderIntervalDays: z
      .number()
      .int()
      .min(1, 'Reminder interval must be at least 1 day')
      .max(90, 'Reminder interval cannot exceed 90 days')
      .optional()
      .default(7),
  });

  const CaseRecordSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    syntheticTag: z.string().nullable().optional(),
    buyerName: z.string().min(1),
    buyerEmail: z.string().optional().nullable(),
    supplierName: z.string().min(1),
    invoiceRef: z.string().min(1),
    invoiceDate: z.string().nullable(),
    dueDate: z.string().nullable(),
    paymentTerms: z.string().nullable(),
    reminderIntervalDays: z.number().int().min(1),
    nextFollowUpDate: z.string().nullable(),
    status: z.enum(CASE_STATUSES),
    activeStage: z.enum(['upload', 'extract', 'validate', 'reconcile', 'review']),
    poTotalPaise: z.number().int().nonnegative().nullable(),
    invoiceTotalPaise: z.number().int().nonnegative().nullable(),
    deliveryTotalPaise: z.number().int().nonnegative().nullable(),
    documents: z.array(DocumentSchema),
    extractedFields: z.array(ExtractedFieldSchema),
    payments: z.array(PaymentRecordSchema),
    discrepancies: z.array(
      z.object({
        id: z.string().min(1),
        decision: z.enum(DISCREPANCY_DECISIONS),
        note: z.string().optional(),
      })
    ),
    reminderDraft: z.string(),
    draftApproved: z.boolean(),
    timeline: z.array(TimelineEventSchema),
  });

  return {
    EvidenceRefSchema,
    DocumentSchema,
    ExtractedFieldSchema,
    PaymentRecordSchema,
    HumanDecisionSchema,
    TimelineEventSchema,
    CreateCaseInputSchema,
    CaseRecordSchema,
  };
}
