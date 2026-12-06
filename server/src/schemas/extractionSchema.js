import { z } from 'zod';

export const EXTRACTION_DOC_TYPES = [
  'purchase_order',
  'invoice',
  'delivery_challan',
  'payment_proof',
  'correspondence',
  'unknown',
];

export const ModelEvidenceSchema = z.object({
  field: z.string().min(1),
  page: z.number().int().positive().nullable().default(null),
  sourceText: z.string().min(1),
});

export const ModelExtractedFieldSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  value: z.string().nullable(),
  confidence: z.enum(['high', 'medium', 'low']),
  reviewRequired: z.boolean(),
  reviewReason: z.string().nullable().optional(),
  evidence: ModelEvidenceSchema.nullable(),
});

export const ModelExtractionOutputSchema = z.object({
  documentType: z.enum(EXTRACTION_DOC_TYPES),
  documentCode: z.string().nullable(),
  title: z.string().nullable(),
  issuer: z.string().nullable(),
  buyerName: z.string().nullable(),
  issuedDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  paymentTerms: z.string().nullable(),
  primaryAmountText: z.string().nullable(),
  paymentReference: z.string().nullable(),
  summary: z.string().min(1),
  fields: z.array(ModelExtractedFieldSchema).min(1),
});

export function mapModelTypeToCaseDocType(modelType) {
  switch (modelType) {
    case 'purchase_order':
      return 'po';
    case 'invoice':
      return 'invoice';
    case 'delivery_challan':
      return 'challan';
    case 'payment_proof':
      return 'payment_proof';
    default:
      return 'correspondence';
  }
}
