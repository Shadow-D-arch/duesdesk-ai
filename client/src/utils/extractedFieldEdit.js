import { parseRupeesToPaise } from '@shared/constants/money.js';
import {
  collapseWhitespace,
  MAX_DATE_ISO,
  MAX_FREE_TEXT_LENGTH,
  MIN_DATE_ISO,
  validateExtractedFieldByType,
  validateFreeText,
} from '@shared/schemas/inputValidation.js';
import { isFieldNeedingReview } from './extractionStatus.js';

export const NOT_IN_DOCUMENT_TOOLTIP =
  'Use this when the document does not contain this value. DuesDesk will not guess it.';

const REQUIRED_KEYS_BY_DOC_TYPE = {
  po: new Set([
    'po_number',
    'issue_date',
    'issued_date',
    'po_date',
    'primary_amount',
    'supplier_name',
    'buyer_name',
  ]),
  invoice: new Set([
    'invoice_number',
    'invoice_date',
    'issue_date',
    'issued_date',
    'due_date',
    'primary_amount',
    'supplier_name',
    'buyer_name',
  ]),
  challan: new Set(['challan_number', 'delivery_date', 'primary_amount']),
  payment_proof: new Set(['payment_reference', 'payment_date', 'primary_amount']),
};

export function classifyExtractedFieldEditType(field) {
  const key = String(field?.key || '').trim().toLowerCase();
  const label = String(field?.label || '').trim().toLowerCase();

  if (
    ['due_date', 'invoice_date', 'issue_date', 'issued_date', 'delivery_date', 'payment_date'].includes(key) ||
    /\bdate\b/.test(label)
  ) {
    return {
      kind: 'date',
      inputType: 'date',
      min: MIN_DATE_ISO,
      max: MAX_DATE_ISO,
      maxLength: 10,
      requiresReason: true,
      hint: `Enter a valid date between ${MIN_DATE_ISO} and ${MAX_DATE_ISO}.`,
    };
  }

  if (
    ['primary_amount', 'primary_amount_parse'].includes(key) ||
    /\b(?:amount|total|value|paid|credit|balance)\b/.test(label)
  ) {
    return {
      kind: 'amount',
      inputType: 'text',
      inputMode: 'decimal',
      maxLength: 32,
      requiresReason: true,
      hint: 'Enter a positive INR amount (for example 200000 or 2,00,000.00).',
    };
  }

  if (
    ['payment_reference', 'invoice_number', 'po_number', 'challan_number'].includes(key) ||
    /\b(?:reference|ref|number|utr)\b/.test(label)
  ) {
    return {
      kind: 'reference',
      inputType: 'text',
      maxLength: 40,
      requiresReason: true,
      hint: 'Use 3-40 letters, numbers, or - _ / characters.',
    };
  }

  const maxLength = /remark|note|term/.test(`${key} ${label}`) ? MAX_FREE_TEXT_LENGTH : 200;
  return {
    kind: 'text',
    inputType: 'text',
    maxLength,
    requiresReason: false,
    hint: `Up to ${maxLength} characters.`,
  };
}

export function validateEditedFieldInput(field, rawValue, rawReason = '') {
  const config = classifyExtractedFieldEditType(field);
  const trimmed = String(rawValue ?? '').trim();

  if (!trimmed) {
    return {
      valid: false,
      value: null,
      reason: null,
      error: 'Enter a value before saving, or use "Not in document".',
      reasonError: null,
      config,
    };
  }

  const valueCheck = validateExtractedFieldByType(field, trimmed);
  if (!valueCheck.valid) {
    return {
      valid: false,
      value: null,
      reason: null,
      error: valueCheck.error,
      reasonError: null,
      config,
    };
  }

  const prevNorm = collapseWhitespace(field?.value ?? '').toLowerCase();
  const nextNorm = collapseWhitespace(valueCheck.value ?? '').toLowerCase();
  const valueChanged = prevNorm !== nextNorm;

  let cleanReason = '';
  if (config.requiresReason && valueChanged) {
    const reasonCheck = validateFreeText(rawReason, {
      required: true,
      maxLength: 200,
      label: 'Edit reason',
    });
    if (!reasonCheck.valid) {
      return {
        valid: false,
        value: null,
        reason: null,
        error: null,
        reasonError: reasonCheck.error,
        config,
      };
    }
    if (reasonCheck.value.length < 3) {
      return {
        valid: false,
        value: null,
        reason: null,
        error: null,
        reasonError: 'Edit reason must be 3-200 characters.',
        config,
      };
    }
    cleanReason = reasonCheck.value;
  } else if (rawReason && String(rawReason).trim()) {
    const optReason = validateFreeText(rawReason, {
      required: false,
      maxLength: 200,
      label: 'Edit reason',
    });
    if (!optReason.valid) {
      return {
        valid: false,
        value: null,
        reason: null,
        error: null,
        reasonError: optReason.error,
        config,
      };
    }
    cleanReason = optReason.value;
  }

  return {
    valid: true,
    value: valueCheck.value,
    reason: cleanReason || null,
    error: null,
    reasonError: null,
    config,
  };
}

export function doesEditedValueMatchQuote(value, sourceText) {
  const quote = collapseWhitespace(sourceText ?? '');
  if (
    !quote ||
    /^no verbatim quote$/i.test(quote) ||
    /^pending backend extraction$/i.test(quote)
  ) {
    return true;
  }

  const val = collapseWhitespace(value ?? '');
  if (!val) return true;

  const lowerQuote = quote.toLowerCase();
  const lowerVal = val.toLowerCase();
  if (lowerQuote.includes(lowerVal)) return true;

  // Match numeric rupee equivalence (e.g. "200000" or "2,00,000" vs "INR 2,00,000.00")
  const valPaise = parseRupeesToPaise(val.replace(/^(?:₹|Rs\.?|INR)\s*/i, ''));
  if (valPaise !== null) {
    const amountMatches = quote.match(/[₹\d][\d,]*\.?\d{0,2}/g) || [];
    for (const token of amountMatches) {
      const tokenPaise = parseRupeesToPaise(token);
      if (tokenPaise !== null && tokenPaise === valPaise) {
        return true;
      }
    }
    return false;
  }

  // Strip punctuation/spaces fallback for references or party names
  const alphaQuote = lowerQuote.replace(/[^a-z0-9]/g, '');
  const alphaVal = lowerVal.replace(/[^a-z0-9]/g, '');
  return Boolean(alphaVal && alphaQuote.includes(alphaVal));
}

export function canMarkFieldNotInDocument(field, docType = null) {
  if (!field) return false;
  if (field.explicitlyMissing || isFieldNeedingReview(field)) return true;

  const key = String(field.key || '').trim().toLowerCase();
  const label = String(field.label || '').trim().toLowerCase();
  const requiredSet = REQUIRED_KEYS_BY_DOC_TYPE[docType];
  if (requiredSet && requiredSet.has(key)) return true;

  if (docType === 'invoice') {
    return (
      /\b(?:invoice|due|issue|total|amount|supplier|buyer)\b/.test(label) &&
      !/description|line item/i.test(label)
    );
  }
  if (docType === 'po') {
    return /\b(?:po|order|issue|total|amount|supplier|buyer)\b/.test(label);
  }
  if (docType === 'challan') {
    return /\b(?:challan|delivery|accepted|total|amount|value)\b/.test(label);
  }
  if (docType === 'payment_proof') {
    return /\b(?:payment|utr|reference|paid|date|amount)\b/.test(label);
  }

  return false;
}
