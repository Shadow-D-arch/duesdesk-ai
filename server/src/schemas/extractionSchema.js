import { z } from 'zod';
import { normalizeDocumentCategory } from '../../../shared/constants/documentRelevance.js';

export const EXTRACTION_DOC_TYPES = [
  'purchase_order',
  'invoice',
  'delivery_challan',
  'payment_proof',
  'buyer_correspondence',
  'correspondence',
  'other_payment_document',
  'irrelevant_document',
  'uncertain',
  'unknown',
];

export const RELEVANCE_STATUS_ENUM = ['relevant', 'irrelevant', 'uncertain'];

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
  relevanceStatus: z.enum(RELEVANCE_STATUS_ENUM).optional(),
  confidenceScore: z.number().min(0).max(1).nullable().optional(),
  classificationReason: z.string().nullable().optional(),
  supportingEvidence: z.array(z.string()).nullable().optional(),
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
  fields: z.array(ModelExtractedFieldSchema).default([]),
});

export function mapModelTypeToCaseDocType(modelType) {
  return normalizeDocumentCategory(modelType).caseDocType;
}
