import { z } from 'zod';
import { createSchemas } from '@shared/schemas/createSchemas.js';

export const {
  EvidenceRefSchema,
  DocumentSchema,
  ExtractedFieldSchema,
  PaymentRecordSchema,
  HumanDecisionSchema,
  TimelineEventSchema,
  CreateCaseInputSchema,
  CaseRecordSchema,
  StoredCaseRecordSchema,
} = createSchemas(z);
