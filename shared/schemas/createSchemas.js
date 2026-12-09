import {
  CASE_STATUSES,
  DISCREPANCY_DECISIONS,
  DOCUMENT_TYPES,
  UPLOAD_RULES,
} from '../constants/caseStatuses.js';
import {
  arePartyNamesSame,
  MAX_RUPEES_AMOUNT_PAISE,
  validateInvoiceRef,
  validateOptionalAddress,
  validateOptionalChallanRef,
  validateOptionalContactName,
  validateOptionalEmail,
  validateOptionalGstin,
  validateOptionalPoRef,
  validatePartyName,
} from './inputValidation.js';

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

  const LenientEvidenceRefSchema = z.object({
    document: z.string().min(1),
    page: z.number().int().positive().nullable().optional(),
    sourceText: z.string().nullable().optional(),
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

  const StoredDocumentSchema = z.object({
    id: z.string().min(1),
    type: z.enum(docTypeIds),
    userOverrodeType: z.boolean().optional(),
    code: z.string().min(1),
    title: z.string().min(1),
    issuer: z.string().nullable().optional(),
    issuedDate: z.string().nullable().optional(),
    fileName: z.string().min(1),
    mimeType: z.string().optional(),
    sizeBytes: z.number().nonnegative().optional(),
    extractedAmountPaise: z.number().int().nonnegative().nullable().optional(),
    extractedBuyerName: z.string().nullable().optional(),
    extractedSupplierName: z.string().nullable().optional(),
    extractedBuyerGstin: z.string().nullable().optional(),
    extractedSupplierGstin: z.string().nullable().optional(),
    extractedInvoiceRef: z.string().nullable().optional(),
    verified: z.boolean().optional(),
    extractStatus: z.string().nullable().optional(),
    extractionMode: z.string().nullable().optional(),
    extractionLabel: z.string().nullable().optional(),
    extractError: z.string().nullable().optional(),
    inMemoryOnly: z.boolean().optional(),
    summary: z.string().nullable().optional(),
    paymentReference: z.string().nullable().optional(),
    evidenceRef: LenientEvidenceRefSchema.nullable().optional(),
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

  const StoredExtractedFieldSchema = z.object({
    id: z.string().min(1),
    docId: z.string().min(1),
    key: z.string().optional(),
    label: z.string().min(1),
    value: z.string().nullable().optional(),
    status: z.string().optional(),
    confidence: z.enum(['high', 'medium', 'low']).optional(),
    needsReview: z.boolean().optional(),
    reviewReason: z.string().nullable().optional(),
    confirmed: z.boolean().optional(),
    explicitlyMissing: z.boolean().optional(),
    evidenceStatus: z.string().optional(),
    evidenceRef: LenientEvidenceRefSchema.nullable().optional(),
    aiOriginalValue: z.string().nullable().optional(),
    aiOriginalNeedsReview: z.boolean().optional(),
    aiOriginalStatus: z.string().optional(),
    editedByYou: z.boolean().optional(),
    editReason: z.string().nullable().optional(),
  });

  const PaymentRecordSchema = z.object({
    id: z.string().min(1),
    reference: z.string().min(1, 'Payment reference is required'),
    date: z.string().min(1, 'Payment date is required'),
    channel: z.string().min(1),
    amountPaise: z.number().int().positive('Payment amount must be greater than zero'),
  });

  const StoredPaymentRecordSchema = z.object({
    id: z.string().min(1),
    reference: z.string().min(1),
    date: z.string().min(1),
    channel: z.string().min(1),
    amountPaise: z.number().int().positive(),
    note: z.string().optional(),
    origin: z.string().optional(),
    sourceDoc: z.string().optional(),
  });

  const HumanDecisionSchema = z.object({
    discrepancyId: z.string().min(1),
    decision: z.enum(DISCREPANCY_DECISIONS),
    note: z.string().max(500).optional(),
  });

  const TimelineEventSchema = z.object({
    id: z.string().min(1),
    timestamp: z.string().min(1),
    type: z.string().min(1),
    description: z.string().min(1),
  });

  const FollowUpEntrySchema = z.object({
    id: z.string().min(1),
    date: z.string().min(1),
    channel: z.string().min(1),
    outcome: z.string().optional(),
    note: z.string().optional(),
    nextFollowUpDate: z.string().nullable().optional(),
  });

  const GuidanceItemSchema = z.object({
    topicId: z.string().optional(),
    status: z.string().optional(),
    sourceTitle: z.string().optional(),
    sourceUrl: z.string().optional(),
    retrievedAt: z.string().nullable().optional(),
    excerpt: z.string().nullable().optional(),
    message: z.string().nullable().optional(),
    reason: z.string().nullable().optional(),
  });

  const GuidanceSlotSchema = z
    .object({
      status: z.string().optional(),
      sourceTitle: z.string().optional(),
      sourceUrl: z.string().optional(),
      retrievedAt: z.string().nullable().optional(),
      excerpt: z.string().nullable().optional(),
      disclaimer: z.string().optional(),
      items: z.array(GuidanceItemSchema).optional(),
    })
    .nullable()
    .optional();

  const EnteredDetailsSchema = z
    .object({
      buyerName: z.string().optional(),
      supplierName: z.string().optional(),
      buyerGstin: z.string().nullable().optional(),
      supplierGstin: z.string().nullable().optional(),
      invoiceRef: z.string().optional(),
      poRef: z.string().nullable().optional(),
      challanRef: z.string().nullable().optional(),
      buyerContactName: z.string().nullable().optional(),
      supplierContactName: z.string().nullable().optional(),
      buyerAddress: z.string().nullable().optional(),
      supplierAddress: z.string().nullable().optional(),
      invoiceAmountPaise: z.number().int().positive().optional(),
    })
    .nullable()
    .optional();

  const CaseDetailsDecisionEntrySchema = z.object({
    status: z.enum(['use_doc', 'keep_entry', 'confirmed_similar']),
    note: z.string().optional(),
  });

  const CreateCaseInputSchema = z
    .object({
      buyerName: z.string(),
      buyerEmail: z.string().optional().nullable(),
      buyerGstin: z.string().optional().nullable(),
      buyerContactName: z.string().optional().nullable(),
      buyerAddress: z.string().optional().nullable(),
      supplierName: z.string(),
      supplierGstin: z.string().optional().nullable(),
      supplierContactName: z.string().optional().nullable(),
      supplierAddress: z.string().optional().nullable(),
      invoiceRef: z.string(),
      poRef: z.string().optional().nullable(),
      challanRef: z.string().optional().nullable(),
      invoiceAmountPaise: z
        .number()
        .int()
        .positive('Claimed amount must be greater than zero')
        .max(
          MAX_RUPEES_AMOUNT_PAISE,
          'Claimed amount cannot exceed ₹100 crore (₹1,00,00,00,000).'
        ),
      invoiceDate: z.string().trim().optional().nullable(),
      dueDate: z.string().trim().optional().nullable(),
      reminderIntervalDays: z
        .number()
        .int()
        .min(1, 'Reminder interval must be at least 1 day')
        .max(90, 'Reminder interval cannot exceed 90 days')
        .optional()
        .default(7),
    })
    .superRefine((val, ctx) => {
      const buyerCheck = validatePartyName(val.buyerName, 'Buyer company');
      if (!buyerCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['buyerName'],
          message: buyerCheck.error,
        });
      }

      const supplierCheck = validatePartyName(val.supplierName, 'Supplier company');
      if (!supplierCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['supplierName'],
          message: supplierCheck.error,
        });
      }

      if (
        buyerCheck.valid &&
        supplierCheck.valid &&
        arePartyNamesSame(buyerCheck.value, supplierCheck.value)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['supplierName'],
          message: 'Buyer and supplier must be different companies.',
        });
      }

      const refCheck = validateInvoiceRef(val.invoiceRef);
      if (!refCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['invoiceRef'],
          message: refCheck.error,
        });
      }

      const emailCheck = validateOptionalEmail(val.buyerEmail);
      if (!emailCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['buyerEmail'],
          message: emailCheck.error,
        });
      }

      const buyerGstinCheck = validateOptionalGstin(val.buyerGstin, 'Buyer GSTIN');
      if (!buyerGstinCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['buyerGstin'],
          message: buyerGstinCheck.error,
        });
      }

      const supplierGstinCheck = validateOptionalGstin(val.supplierGstin, 'Supplier GSTIN');
      if (!supplierGstinCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['supplierGstin'],
          message: supplierGstinCheck.error,
        });
      }

      const poRefCheck = validateOptionalPoRef(val.poRef);
      if (!poRefCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['poRef'],
          message: poRefCheck.error,
        });
      }

      const challanRefCheck = validateOptionalChallanRef(val.challanRef);
      if (!challanRefCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['challanRef'],
          message: challanRefCheck.error,
        });
      }

      const buyerContactCheck = validateOptionalContactName(
        val.buyerContactName,
        'Buyer contact name'
      );
      if (!buyerContactCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['buyerContactName'],
          message: buyerContactCheck.error,
        });
      }

      const supplierContactCheck = validateOptionalContactName(
        val.supplierContactName,
        'Supplier contact name'
      );
      if (!supplierContactCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['supplierContactName'],
          message: supplierContactCheck.error,
        });
      }

      const buyerAddressCheck = validateOptionalAddress(val.buyerAddress, 'Buyer address');
      if (!buyerAddressCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['buyerAddress'],
          message: buyerAddressCheck.error,
        });
      }

      const supplierAddressCheck = validateOptionalAddress(
        val.supplierAddress,
        'Supplier address'
      );
      if (!supplierAddressCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['supplierAddress'],
          message: supplierAddressCheck.error,
        });
      }
    })
    .transform((val) => ({
      ...val,
      buyerName: validatePartyName(val.buyerName, 'Buyer company').value,
      supplierName: validatePartyName(val.supplierName, 'Supplier company').value,
      invoiceRef: validateInvoiceRef(val.invoiceRef).value,
      buyerEmail: validateOptionalEmail(val.buyerEmail).value,
      buyerGstin: validateOptionalGstin(val.buyerGstin, 'Buyer GSTIN').value,
      supplierGstin: validateOptionalGstin(val.supplierGstin, 'Supplier GSTIN').value,
      poRef: validateOptionalPoRef(val.poRef).value,
      challanRef: validateOptionalChallanRef(val.challanRef).value,
      buyerContactName: validateOptionalContactName(
        val.buyerContactName,
        'Buyer contact name'
      ).value,
      supplierContactName: validateOptionalContactName(
        val.supplierContactName,
        'Supplier contact name'
      ).value,
      buyerAddress: validateOptionalAddress(val.buyerAddress, 'Buyer address').value,
      supplierAddress: validateOptionalAddress(val.supplierAddress, 'Supplier address').value,
    }));

  const CaseRecordSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    syntheticTag: z.string().nullable().optional(),
    buyerName: z.string().min(1),
    buyerEmail: z.string().optional().nullable(),
    buyerGstin: z.string().nullable().optional(),
    supplierName: z.string().min(1),
    supplierGstin: z.string().nullable().optional(),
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

  // Structural schema for browser localStorage loading:
  // validates types/structure & strips unknown/dangerous keys without rejecting legacy text formats.
  const StoredCaseRecordSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    syntheticTag: z.string().nullable().optional(),
    buyerName: z.string().min(1),
    buyerEmail: z.string().nullable().optional(),
    buyerGstin: z.string().nullable().optional(),
    buyerContactName: z.string().nullable().optional(),
    buyerAddress: z.string().nullable().optional(),
    supplierName: z.string().min(1),
    supplierGstin: z.string().nullable().optional(),
    supplierContactName: z.string().nullable().optional(),
    supplierAddress: z.string().nullable().optional(),
    invoiceRef: z.string().min(1),
    poRef: z.string().nullable().optional(),
    challanRef: z.string().nullable().optional(),
    invoiceDate: z.string().nullable().optional(),
    dueDate: z.string().nullable().optional(),
    paymentTerms: z.string().nullable().optional(),
    reminderIntervalDays: z.number().int().min(1).max(365).optional(),
    nextFollowUpDate: z.string().nullable().optional(),
    status: z.enum(CASE_STATUSES),
    activeStage: z.enum(['upload', 'extract', 'validate', 'reconcile', 'review']),
    poTotalPaise: z.number().int().nonnegative().nullable().optional(),
    invoiceTotalPaise: z.number().int().nonnegative().nullable().optional(),
    deliveryTotalPaise: z.number().int().nonnegative().nullable().optional(),
    documents: z.array(StoredDocumentSchema),
    extractedFields: z.array(StoredExtractedFieldSchema),
    payments: z.array(StoredPaymentRecordSchema),
    discrepancies: z.array(
      z.object({
        id: z.string().min(1),
        decision: z.enum(DISCREPANCY_DECISIONS),
        note: z.string().optional(),
      })
    ),
    followUps: z.array(FollowUpEntrySchema).optional(),
    guidance: GuidanceSlotSchema,
    supplierRegistrationStatus: z.string().optional(),
    reminderAmountChoice: z.string().nullable().optional(),
    reminderDraft: z.string(),
    reminderDraftEdited: z.boolean().optional(),
    reminderDraftStale: z.boolean().optional(),
    draftApproved: z.boolean().optional(),
    draftApprovedAt: z.string().nullable().optional(),
    statusNote: z.string().optional(),
    enteredDetails: EnteredDetailsSchema,
    caseDetailsDecisions: z.record(z.string(), CaseDetailsDecisionEntrySchema).optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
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
    StoredCaseRecordSchema,
  };
}
