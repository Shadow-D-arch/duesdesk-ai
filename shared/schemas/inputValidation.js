import { parseRupeesToPaise } from '../constants/money.js';

export const MAX_RUPEES_AMOUNT_PAISE = 100_000_000_000; // ₹100 crore (1,00,00,00,000 * 100)
export const MIN_DATE_ISO = '2000-01-01';
export const MAX_DATE_ISO = '2100-12-31';
export const MAX_FOLLOWUP_DAYS_AHEAD = 365;
export const MAX_FREE_TEXT_LENGTH = 500;

export const MAX_PDF_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_FILES_COUNT = 6;
export const MAX_PDF_PAGES = 20;
export const MAX_EXTRACTED_TEXT_CHARS = 60_000;

export const ALLOWED_FOLLOWUP_CHANNELS = ['call', 'email', 'WhatsApp', 'visit', 'other'];
export const ALLOWED_OFFICIAL_GUIDANCE_DOMAINS = ['gov.in', 'nic.in'];

// ASCII control chars, DEL, zero-width chars (ZWSP/ZWNJ/ZWJ/BOM/WordJoiner), and Bidi overrides
const FORBIDDEN_CHARS_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F\u200B-\u200D\uFEFF\u2060\u202A-\u202E\u2066-\u2069]/;
const STRIP_CONTROL_AND_INVISIBLE_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F\u200B-\u200D\uFEFF\u2060\u202A-\u202E\u2066-\u2069]/g;

// Allowed company characters: Unicode letters + combining marks (covers Indic scripts), digits, spaces, . , & ' ( ) / -
const PARTY_NAME_ALLOWED_RE = /^[\p{L}\p{M}\p{N} .,&'()/\-]+$/u;
const UNICODE_LETTER_RE = /\p{L}/gu;
const LEGAL_SUFFIX_RE =
  /(?:^|\s)(?:pvt|private|ltd|limited|llp|co|company|inc|corp)(?=\s|$)/gi;

const INVOICE_REF_RE = /^[A-Za-z0-9_\-/]{3,30}$/;
const PAYMENT_REF_RE = /^[A-Za-z0-9_\-/]{3,40}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Strict INR decimal syntax after currency prefix removal:
// either plain digits, international 3-digit grouping, or Indian 2,2,3 grouping; max 2 decimals.
const VALID_AMOUNT_NUMBER_RE =
  /^(?:\d+(?:\.\d{1,2})?|\d{1,3}(?:,\d{2})*,\d{3}(?:\.\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?)$/;

export function collapseWhitespace(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasControlOrInvisibleChars(value) {
  return FORBIDDEN_CHARS_RE.test(String(value ?? ''));
}

export function stripControlAndInvisibleChars(value) {
  return String(value ?? '').replace(STRIP_CONTROL_AND_INVISIBLE_RE, '');
}

export function sanitizeFreeText(value, { maxLength = MAX_FREE_TEXT_LENGTH } = {}) {
  const stripped = stripControlAndInvisibleChars(value)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
  if (stripped.length <= maxLength) return stripped;
  return stripped.slice(0, maxLength).trim();
}

export function validateFreeText(
  value,
  { required = false, maxLength = MAX_FREE_TEXT_LENGTH, label = 'Note' } = {}
) {
  const stripped = stripControlAndInvisibleChars(value);
  const cleaned = collapseWhitespace(stripped);

  if (required && !cleaned) {
    return {
      valid: false,
      value: '',
      error: `${label} is required.`,
    };
  }
  if (cleaned.length > maxLength) {
    return {
      valid: false,
      value: cleaned,
      error: `${label} must be ${maxLength} characters or fewer (currently ${cleaned.length}).`,
    };
  }
  return { valid: true, value: cleaned, error: null };
}

/**
 * Strips punctuation and common Indian/global corporate suffixes for tolerant company matching.
 */
export function normalizePartyName(rawName) {
  const stripped = stripControlAndInvisibleChars(rawName)
    .toLowerCase()
    .replace(/[.,&'()/\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped) return '';

  let current = stripped;
  for (let i = 0; i < 4; i += 1) {
    const next = current.replace(LEGAL_SUFFIX_RE, ' ').replace(/\s+/g, ' ').trim();
    if (next === current) break;
    current = next;
  }
  return current;
}

export function arePartyNamesSame(nameA, nameB) {
  const normA = normalizePartyName(nameA);
  const normB = normalizePartyName(nameB);
  if (!normA || !normB) return false;
  return normA === normB;
}

export function validatePartyName(raw, label = 'Company name') {
  if (typeof raw !== 'string') {
    return { valid: false, value: '', error: `${label} is required.` };
  }
  if (hasControlOrInvisibleChars(raw)) {
    return {
      valid: false,
      value: '',
      error: `${label} contains unsupported control or invisible characters.`,
    };
  }

  const cleaned = collapseWhitespace(raw);
  if (cleaned.length < 2 || cleaned.length > 120) {
    return {
      valid: false,
      value: cleaned,
      error: `${label} must be between 2 and 120 characters.`,
    };
  }
  if (!PARTY_NAME_ALLOWED_RE.test(cleaned)) {
    return {
      valid: false,
      value: cleaned,
      error: `${label} may only contain letters, digits, spaces, and . , & ' ( ) / -`,
    };
  }
  const letters = cleaned.match(UNICODE_LETTER_RE) || [];
  if (letters.length < 2) {
    return {
      valid: false,
      value: cleaned,
      error: `${label} must include at least 2 letters.`,
    };
  }
  const plausibility = checkPartyNamePlausibility(cleaned, label);
  if (plausibility.unusual) {
    return {
      valid: false,
      value: cleaned,
      error: plausibility.blockingError || plausibility.message,
    };
  }
  return { valid: true, value: cleaned, error: null };
}

export function validateDocumentReference(
  raw,
  {
    required = false,
    minLength = 4,
    maxLength = 30,
    requireDigit = true,
    preserveCase = false,
    label = 'Document reference',
  } = {}
) {
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
    if (!required) {
      return { valid: true, provided: false, value: null, error: null };
    }
    return {
      valid: false,
      provided: false,
      value: '',
      error: `${label} is required.`,
    };
  }
  if (typeof raw !== 'string') {
    return {
      valid: false,
      provided: true,
      value: '',
      error: `${label} must be text.`,
    };
  }
  if (hasControlOrInvisibleChars(raw)) {
    return {
      valid: false,
      provided: true,
      value: '',
      error: `${label} contains unsupported control or invisible characters.`,
    };
  }

  const trimmed = raw.trim();
  const allowedRe = new RegExp(`^[A-Za-z0-9_\\-/]{3,${maxLength}}$`);
  if (!allowedRe.test(trimmed)) {
    return {
      valid: false,
      provided: true,
      value: trimmed,
      error: `${label} can only contain letters, numbers, - _ / and must be ${minLength}-${maxLength} characters.`,
    };
  }

  const plausibility = checkDocumentRefPlausibility(trimmed, {
    minLength,
    requireDigit,
    label,
  });
  if (plausibility.unusual) {
    return {
      valid: false,
      provided: true,
      value: trimmed,
      error: plausibility.blockingError || plausibility.message,
    };
  }

  return {
    valid: true,
    provided: true,
    value: preserveCase ? trimmed : trimmed.toUpperCase(),
    error: null,
  };
}

export function validateInvoiceRef(raw) {
  const res = validateDocumentReference(raw, {
    required: true,
    minLength: 4,
    maxLength: 30,
    requireDigit: true,
    preserveCase: false,
    label: 'Invoice reference',
  });
  return { valid: res.valid, value: res.value, error: res.error };
}

export function validateOptionalPoRef(raw) {
  return validateDocumentReference(raw, {
    required: false,
    minLength: 4,
    maxLength: 30,
    requireDigit: true,
    preserveCase: false,
    label: 'Purchase order reference',
  });
}

export function validateOptionalChallanRef(raw) {
  return validateDocumentReference(raw, {
    required: false,
    minLength: 4,
    maxLength: 30,
    requireDigit: true,
    preserveCase: false,
    label: 'Delivery challan reference',
  });
}

export function validatePaymentReference(raw) {
  if (typeof raw !== 'string') {
    return {
      valid: false,
      value: '',
      error: 'Enter UTR / remittance reference number.',
    };
  }
  const res = validateDocumentReference(raw, {
    required: true,
    minLength: 4,
    maxLength: 40,
    requireDigit: false,
    preserveCase: true,
    label: 'Payment reference',
  });
  return { valid: res.valid, value: res.value, error: res.error };
}

export function validateRupeeAmountInput(
  raw,
  { label = 'Amount', maxPaise = MAX_RUPEES_AMOUNT_PAISE } = {}
) {
  if (raw === null || raw === undefined) {
    return {
      valid: false,
      paise: null,
      error: `${label} is required (for example 200000 or 2,00,000.00).`,
    };
  }

  if (typeof raw === 'string' && hasControlOrInvisibleChars(raw)) {
    return {
      valid: false,
      paise: null,
      error: `${label} contains unsupported control or invisible characters.`,
    };
  }

  const trimmed = String(raw).trim();
  if (!trimmed) {
    return {
      valid: false,
      paise: null,
      error: `${label} is required (for example 200000 or 2,00,000.00).`,
    };
  }

  if (/^-/.test(trimmed)) {
    return {
      valid: false,
      paise: null,
      error: `${label} must be positive and cannot be negative.`,
    };
  }

  if (/[eE]/.test(trimmed.replace(/^(?:INR|Rs\.?|₹)\s*/i, ''))) {
    return {
      valid: false,
      paise: null,
      error: `${label} cannot use scientific notation; enter standard digits.`,
    };
  }

  // Strip optional leading ₹, Rs, Rs., or INR prefix
  const withoutCurrency = trimmed.replace(/^(?:₹|Rs\.?|INR)\s*/i, '').trim();
  if (!withoutCurrency) {
    return {
      valid: false,
      paise: null,
      error: `${label} must include numeric digits after the currency symbol.`,
    };
  }

  const dotCount = (withoutCurrency.match(/\./g) || []).length;
  if (dotCount > 1) {
    return {
      valid: false,
      paise: null,
      error: `${label} can contain at most one decimal point.`,
    };
  }

  const dotIdx = withoutCurrency.indexOf('.');
  if (dotIdx !== -1 && withoutCurrency.length - dotIdx - 1 > 2) {
    return {
      valid: false,
      paise: null,
      error: `${label} can have at most 2 decimal places.`,
    };
  }

  if (!VALID_AMOUNT_NUMBER_RE.test(withoutCurrency)) {
    return {
      valid: false,
      paise: null,
      error: `${label} format is invalid; use digits with optional commas and up to 2 decimals (e.g., 2,00,000.00).`,
    };
  }

  const paise = parseRupeesToPaise(withoutCurrency);
  if (paise === null || paise <= 0) {
    return {
      valid: false,
      paise: null,
      error: `${label} must be greater than zero.`,
    };
  }

  if (paise > maxPaise) {
    return {
      valid: false,
      paise: null,
      error: `${label} cannot exceed ₹100 crore (₹1,00,00,00,000).`,
    };
  }

  return { valid: true, paise, error: null };
}

export function validateOptionalEmail(raw) {
  if (raw === null || raw === undefined) {
    return { valid: true, value: null, error: null };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: null, error: 'Contact email must be text.' };
  }
  if (hasControlOrInvisibleChars(raw)) {
    return {
      valid: false,
      value: null,
      error: 'Contact email contains unsupported control or invisible characters.',
    };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: null, error: null };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: 'Contact email cannot contain spaces or line breaks.',
    };
  }
  if (trimmed.length > 254) {
    return {
      valid: false,
      value: null,
      error: 'Contact email must be 254 characters or fewer.',
    };
  }
  if (!EMAIL_RE.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: 'Enter a valid email address (for example ap@buyer.com) or leave blank.',
    };
  }
  return { valid: true, value: trimmed, error: null };
}

export function validateCalendarDate(
  raw,
  {
    required = true,
    minDate = MIN_DATE_ISO,
    maxDate = MAX_DATE_ISO,
    label = 'Date',
  } = {}
) {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    if (!required) return { valid: true, value: null, error: null };
    return { valid: false, value: null, error: `${label} is required (YYYY-MM-DD).` };
  }
  if (hasControlOrInvisibleChars(raw)) {
    return {
      valid: false,
      value: null,
      error: `${label} contains invalid characters.`,
    };
  }
  const trimmed = String(raw).trim();
  const match = DATE_ISO_RE.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      value: null,
      error: `${label} must be a real date in YYYY-MM-DD format.`,
    };
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const d = new Date(year, month - 1, day);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return {
      valid: false,
      value: null,
      error: `${label} (${trimmed}) is not a real calendar date.`,
    };
  }

  if (trimmed < MIN_DATE_ISO || trimmed > MAX_DATE_ISO) {
    return {
      valid: false,
      value: null,
      error: `${label} must be between ${MIN_DATE_ISO} and ${MAX_DATE_ISO}.`,
    };
  }
  if (minDate && trimmed < minDate) {
    return {
      valid: false,
      value: null,
      error: `${label} (${trimmed}) cannot be earlier than ${minDate}.`,
    };
  }
  if (maxDate && trimmed > maxDate) {
    return {
      valid: false,
      value: null,
      error: `${label} (${trimmed}) cannot be later than ${maxDate}.`,
    };
  }

  return { valid: true, value: trimmed, error: null };
}

export function addDaysISO(baseISO, days) {
  const match = DATE_ISO_RE.exec(String(baseISO || '').trim());
  if (!match) return null;
  const d = new Date(
    Number.parseInt(match[1], 10),
    Number.parseInt(match[2], 10) - 1,
    Number.parseInt(match[3], 10)
  );
  d.setDate(d.getDate() + Math.trunc(days || 0));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function validateFollowUpDates({
  followUpDate,
  nextFollowUpDate,
  invoiceDate = null,
  createdAtDate = null,
  today,
}) {
  const validToday = validateCalendarDate(today, { label: 'Today' }).value || '2026-12-06';
  const floorCandidate =
    validateCalendarDate(invoiceDate, { required: false }).value ||
    validateCalendarDate(createdAtDate, { required: false }).value ||
    null;

  const fuCheck = validateCalendarDate(followUpDate, {
    required: true,
    minDate: floorCandidate && floorCandidate >= MIN_DATE_ISO ? floorCandidate : MIN_DATE_ISO,
    maxDate: validToday,
    label: 'Follow-up date',
  });
  if (!fuCheck.valid) {
    if (fuCheck.value && fuCheck.value > validToday) {
      return {
        valid: false,
        error: `Follow-up date (${fuCheck.value}) cannot be in the future beyond ${validToday}.`,
      };
    }
    if (floorCandidate && fuCheck.value && fuCheck.value < floorCandidate) {
      return {
        valid: false,
        error: `Follow-up date (${fuCheck.value}) cannot be before ${invoiceDate ? `invoice date (${floorCandidate})` : `case creation date (${floorCandidate})`}.`,
      };
    }
    return { valid: false, error: fuCheck.error };
  }

  const maxNext = addDaysISO(validToday, MAX_FOLLOWUP_DAYS_AHEAD) || MAX_DATE_ISO;
  const nextMin = fuCheck.value > validToday ? fuCheck.value : validToday;
  const nextCheck = validateCalendarDate(nextFollowUpDate, {
    required: true,
    minDate: nextMin,
    maxDate: maxNext,
    label: 'Next follow-up date',
  });
  if (!nextCheck.valid) {
    if (nextCheck.value && nextCheck.value < fuCheck.value) {
      return {
        valid: false,
        error: `Next follow-up date (${nextCheck.value}) cannot be earlier than the follow-up date (${fuCheck.value}).`,
      };
    }
    if (nextCheck.value && nextCheck.value < validToday) {
      return {
        valid: false,
        error: `Next follow-up date (${nextCheck.value}) cannot be earlier than today (${validToday}).`,
      };
    }
    if (nextCheck.value && nextCheck.value > maxNext) {
      return {
        valid: false,
        error: `Next follow-up date (${nextCheck.value}) cannot be more than ${MAX_FOLLOWUP_DAYS_AHEAD} days from today (${maxNext}).`,
      };
    }
    return { valid: false, error: nextCheck.error };
  }

  return {
    valid: true,
    error: null,
    followUpDate: fuCheck.value,
    nextFollowUpDate: nextCheck.value,
  };
}

export function validateExtractedFieldByType(field, rawValue) {
  if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') {
    return { valid: true, value: null, error: null };
  }
  if (hasControlOrInvisibleChars(rawValue)) {
    return {
      valid: false,
      value: null,
      error: `${field?.label || 'Field'} contains unsupported control or invisible characters.`,
    };
  }

  const key = String(field?.key || '').trim().toLowerCase();
  const label = String(field?.label || '').trim().toLowerCase();
  const str = collapseWhitespace(rawValue);

  if (
    ['due_date', 'invoice_date', 'issue_date', 'issued_date', 'delivery_date', 'payment_date'].includes(key) ||
    /\bdate\b/.test(label)
  ) {
    const check = validateCalendarDate(str, {
      required: true,
      label: field?.label || 'Date field',
    });
    return { valid: check.valid, value: check.value, error: check.error };
  }

  if (
    ['primary_amount', 'primary_amount_parse'].includes(key) ||
    /\b(?:amount|total|value|paid|credit)\b/.test(label)
  ) {
    const amtCheck = validateRupeeAmountInput(str, {
      label: field?.label || 'Amount field',
    });
    if (!amtCheck.valid) {
      return { valid: false, value: null, error: amtCheck.error };
    }
    return { valid: true, value: str, error: null };
  }

  if (
    ['payment_reference', 'invoice_number', 'po_number', 'challan_number'].includes(key) ||
    /\b(?:reference|ref|number|utr)\b/.test(label)
  ) {
    const isPaymentRef = key === 'payment_reference' || /\butr\b|\bpayment\b/.test(label);
    const refCheck = validateDocumentReference(str, {
      required: true,
      minLength: 4,
      maxLength: 40,
      requireDigit: !isPaymentRef,
      preserveCase: isPaymentRef,
      label: field?.label || 'Reference',
    });
    if (!refCheck.valid) {
      return {
        valid: false,
        value: null,
        error: refCheck.error,
      };
    }
    return { valid: true, value: refCheck.value, error: null };
  }

  const maxLen = /remark|note|term/.test(`${key} ${label}`) ? MAX_FREE_TEXT_LENGTH : 200;
  if (str.length > maxLen) {
    return {
      valid: false,
      value: null,
      error: `${field?.label || 'Field'} must be ${maxLen} characters or fewer.`,
    };
  }
  return { valid: true, value: str, error: null };
}

export function sanitizeDisplayFileName(rawName) {
  const base = String(rawName ?? '')
    .split(/[\\/]/)
    .pop();
  const cleaned = stripControlAndInvisibleChars(base)
    .replace(/[<>:"|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'uploaded-document.pdf';
  if (cleaned.length <= 120) return cleaned;
  const hasPdf = cleaned.toLowerCase().endsWith('.pdf');
  return hasPdf ? `${cleaned.slice(0, 116)}.pdf` : cleaned.slice(0, 120);
}

export function hasPdfHeaderBytes(bytes) {
  if (!bytes || bytes.length < 4) return false;
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 // F
  );
}

export function isSafeHttpsUrl(rawUrl, allowedDomains = null) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  if (hasControlOrInvisibleChars(rawUrl)) return false;

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || /^[\d.]+$/.test(host) || host.includes(':')) return false;

  if (!allowedDomains) return true;

  return allowedDomains.some((domain) => {
    const norm = String(domain || '').toLowerCase().replace(/^\.+/, '');
    return norm && (host === norm || host.endsWith(`.${norm}`));
  });
}

export function isSafeOfficialGuidanceUrl(rawUrl) {
  return isSafeHttpsUrl(rawUrl, ALLOWED_OFFICIAL_GUIDANCE_DOMAINS);
}

export const RECOGNIZED_BUSINESS_WORDS = new Set([
  'enterprises',
  'enterprise',
  'traders',
  'trading',
  'industries',
  'industrial',
  'manufacturing',
  'castings',
  'forgings',
  'fasteners',
  'packaging',
  'logistics',
  'solutions',
  'services',
  'exports',
  'imports',
  'agency',
  'agencies',
  'associates',
  'brothers',
  'motors',
  'textiles',
  'mills',
  'steels',
  'steel',
  'metals',
  'metal',
  'alloys',
  'alloy',
  'plastics',
  'polymers',
  'foods',
  'pharma',
  'tech',
  'technology',
  'technologies',
  'systems',
  'engineering',
  'engineers',
  'infra',
  'constructions',
  'builders',
  'chemicals',
  'electronics',
  'hardware',
  'tools',
  'works',
  'ventures',
  'group',
  'corporation',
  'corp',
  'limited',
  'ltd',
  'private',
  'pvt',
  'llp',
  'company',
  'co',
  'store',
  'stores',
  'emporium',
  'distributors',
  'suppliers',
  'fabricators',
  'printers',
  'consultants',
  'consultancy',
  'global',
  'overseas',
  'international',
  'india',
]);

export const PARTY_PLAUSIBILITY_MESSAGE =
  'This name looks unusual. Check it against your invoice.';
export const INVOICE_REF_PLAUSIBILITY_MESSAGE =
  'This invoice reference looks unusual (shorter than 4 characters, placeholder text, or missing digits). Check it against your invoice.';

export const STRICT_PLACEHOLDER_WORDS = new Set([
  'dummy',
  'placeholder',
  'fake',
  'asdf',
  'asdfgh',
  'qwerty',
  'zxcvbn',
  'foo',
  'bar',
  'baz',
  'xxx',
  'xxxx',
  'xxxxx',
]);

export const CONTEXTUAL_PLACEHOLDER_WORDS = new Set([
  ...STRICT_PLACEHOLDER_WORDS,
  'test',
  'testing',
  'sample',
  'none',
  'null',
  'nil',
  'na',
  'temp',
  'tbd',
  'unknown',
  'xyz',
  'admin',
  'user',
]);

const LEGAL_ONLY_SUFFIXES = new Set([
  'pvt',
  'private',
  'ltd',
  'limited',
  'llp',
  'co',
  'company',
  'inc',
  'corp',
  'corporation',
]);

const REPEATED_MULTI_CHAR_TOKEN_RE = /^([\p{L}\p{N}])\1+$/u;
const CONTACT_NAME_ALLOWED_RE = /^[\p{L}\p{M} .'-]+$/u;

export function isSingleRepeatedChar(raw) {
  const cleaned = collapseWhitespace(raw);
  if (!cleaned) return false;
  const compact = cleaned.replace(/[^\p{L}\p{N}]/gu, '');
  return compact.length > 0 && new Set([...compact.toLowerCase()]).size === 1;
}

export function checkPartyNamePlausibility(rawName, label = 'Company name') {
  const cleaned = collapseWhitespace(rawName);
  if (!cleaned) {
    return { unusual: false, message: null, blockingError: null };
  }

  const tokens = cleaned.split(/[\s.,&'()/-]+/).filter(Boolean);
  const lowerTokens = tokens.map((t) => t.toLowerCase());
  const totalLetters = (cleaned.match(UNICODE_LETTER_RE) || []).length;

  if (isSingleRepeatedChar(cleaned)) {
    return {
      unusual: true,
      message: PARTY_PLAUSIBILITY_MESSAGE,
      blockingError: `${label} cannot be made of one repeated character (such as "${cleaned}"). Enter the real business name from your invoice.`,
    };
  }

  if (lowerTokens.some((tok) => STRICT_PLACEHOLDER_WORDS.has(tok))) {
    return {
      unusual: true,
      message: PARTY_PLAUSIBILITY_MESSAGE,
      blockingError: `${label} looks like placeholder text ("${cleaned}"). Enter the real business name from your invoice.`,
    };
  }

  const nonLegalTokens = lowerTokens.filter((tok) => !LEGAL_ONLY_SUFFIXES.has(tok));
  if (
    nonLegalTokens.length > 0 &&
    nonLegalTokens.every(
      (tok) =>
        CONTEXTUAL_PLACEHOLDER_WORDS.has(tok) ||
        (tok.length >= 2 && REPEATED_MULTI_CHAR_TOKEN_RE.test(tok))
    )
  ) {
    return {
      unusual: true,
      message: PARTY_PLAUSIBILITY_MESSAGE,
      blockingError: `${label} looks like placeholder text ("${cleaned}"). Enter the real business name from your invoice.`,
    };
  }

  const hasWordWith3PlusLetters = tokens.some(
    (tok) => (tok.match(UNICODE_LETTER_RE) || []).length >= 3
  );
  const hasRecognizedBusinessWord = lowerTokens.some((tok) =>
    RECOGNIZED_BUSINESS_WORDS.has(tok)
  );

  if (hasWordWith3PlusLetters && hasRecognizedBusinessWord) {
    return { unusual: false, message: null, blockingError: null };
  }

  if (!hasWordWith3PlusLetters || totalLetters < 4) {
    return {
      unusual: true,
      message: PARTY_PLAUSIBILITY_MESSAGE,
      blockingError: `${label} must include at least 4 letters and a 3+ letter word (e.g., "SS Enterprises" or "Acme Forgings").`,
    };
  }

  return { unusual: false, message: null, blockingError: null };
}

export function checkDocumentRefPlausibility(
  rawRef,
  { minLength = 4, requireDigit = true, label = 'Document reference' } = {}
) {
  const trimmed = String(rawRef ?? '').trim();
  if (!trimmed) {
    return { unusual: false, message: null, blockingError: null };
  }

  if (isSingleRepeatedChar(trimmed)) {
    return {
      unusual: true,
      message: `${label} looks unusual (repeated character "${trimmed}"). Check it against your document.`,
      blockingError: `${label} cannot be repeated identical characters (such as "${trimmed}"). Enter the real identifier (e.g., INV-2026-0901).`,
    };
  }

  const segments = trimmed
    .split(/[-_/]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const compactLower = trimmed.replace(/[-_/]/g, '').toLowerCase();

  if (
    CONTEXTUAL_PLACEHOLDER_WORDS.has(compactLower) ||
    segments.some(
      (seg) =>
        STRICT_PLACEHOLDER_WORDS.has(seg) ||
        seg === 'test' ||
        seg === 'testing' ||
        seg === 'sample' ||
        seg === 'temp'
    ) ||
    (segments.length > 0 && segments.every((seg) => CONTEXTUAL_PLACEHOLDER_WORDS.has(seg)))
  ) {
    return {
      unusual: true,
      message: `${label} looks like placeholder text. Check it against your document.`,
      blockingError: `${label} looks like placeholder text ("${trimmed}"). Enter a real identifier (e.g., INV-2026-0901).`,
    };
  }

  if (trimmed.length < minLength || (requireDigit && !/\d/.test(trimmed))) {
    const fallbackMessage =
      label === 'Invoice reference'
        ? INVOICE_REF_PLAUSIBILITY_MESSAGE
        : `${label} must be at least ${minLength} characters${requireDigit ? ' and include at least one digit' : ''}.`;
    return {
      unusual: true,
      message: fallbackMessage,
      blockingError: `${label} must be at least ${minLength} characters${requireDigit ? ' and include a digit (e.g., INV-2026-0901)' : ''}.`,
    };
  }

  return { unusual: false, message: null, blockingError: null };
}

/**
 * Backwards-compatible wrapper for Invoice reference plausibility checks.
 */
export function checkInvoiceRefPlausibility(rawRef) {
  return checkDocumentRefPlausibility(rawRef, {
    minLength: 4,
    requireDigit: true,
    label: 'Invoice reference',
  });
}

/**
 * Pure validator for optional Contact names (allows genuine initials like "R. K." or "Om",
 * rejects repeated placeholder letters, placeholder words, and digits).
 */
export function validateOptionalContactName(raw, label = 'Contact name') {
  if (raw === null || raw === undefined) {
    return { valid: true, provided: false, value: null, error: null };
  }
  if (typeof raw !== 'string') {
    return { valid: false, provided: true, value: '', error: `${label} must be text.` };
  }
  if (hasControlOrInvisibleChars(raw)) {
    return {
      valid: false,
      provided: true,
      value: '',
      error: `${label} contains unsupported control or invisible characters.`,
    };
  }

  const cleaned = collapseWhitespace(raw);
  if (!cleaned) {
    return { valid: true, provided: false, value: null, error: null };
  }
  if (cleaned.length < 2 || cleaned.length > 80) {
    return {
      valid: false,
      provided: true,
      value: cleaned,
      error: `${label} must be between 2 and 80 characters (or leave blank).`,
    };
  }
  if (!CONTACT_NAME_ALLOWED_RE.test(cleaned)) {
    return {
      valid: false,
      provided: true,
      value: cleaned,
      error: `${label} can only contain letters, spaces, periods, hyphens, and apostrophes.`,
    };
  }

  const letters = cleaned.match(UNICODE_LETTER_RE) || [];
  if (letters.length < 2) {
    return {
      valid: false,
      provided: true,
      value: cleaned,
      error: `${label} must include at least 2 letters (e.g., "R. K." or "Om").`,
    };
  }

  if (isSingleRepeatedChar(cleaned)) {
    return {
      valid: false,
      provided: true,
      value: cleaned,
      error: `${label} cannot be repeated identical letters ("${cleaned}"). Enter a real name or leave blank.`,
    };
  }

  const tokens = cleaned
    .split(/[\s.'-]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const compactLower = cleaned.replace(/[^\p{L}]/gu, '').toLowerCase();
  if (
    CONTEXTUAL_PLACEHOLDER_WORDS.has(compactLower) ||
    tokens.some((tok) => STRICT_PLACEHOLDER_WORDS.has(tok)) ||
    (tokens.length > 0 && tokens.every((tok) => CONTEXTUAL_PLACEHOLDER_WORDS.has(tok)))
  ) {
    return {
      valid: false,
      provided: true,
      value: cleaned,
      error: `${label} looks like placeholder text ("${cleaned}"). Enter a real contact name or leave blank.`,
    };
  }

  return { valid: true, provided: true, value: cleaned, error: null };
}

/**
 * Pure validator for optional business addresses (allows legitimate short addresses like "Plot 4, Pune",
 * rejects meaningless repeated-char strings, numeric-only inputs, and placeholder words).
 */
export function validateOptionalAddress(raw, label = 'Address') {
  if (raw === null || raw === undefined) {
    return { valid: true, provided: false, value: null, error: null };
  }
  if (typeof raw !== 'string') {
    return { valid: false, provided: true, value: '', error: `${label} must be text.` };
  }
  if (hasControlOrInvisibleChars(raw)) {
    return {
      valid: false,
      provided: true,
      value: '',
      error: `${label} contains unsupported control or invisible characters.`,
    };
  }

  const cleaned = collapseWhitespace(raw);
  if (!cleaned) {
    return { valid: true, provided: false, value: null, error: null };
  }
  if (cleaned.length > 300) {
    return {
      valid: false,
      provided: true,
      value: cleaned,
      error: `${label} must be 300 characters or fewer.`,
    };
  }

  const nonSpace = cleaned.replace(/\s+/g, '');
  const letters = cleaned.match(UNICODE_LETTER_RE) || [];
  if (nonSpace.length < 5 || letters.length < 4 || isSingleRepeatedChar(cleaned)) {
    return {
      valid: false,
      provided: true,
      value: cleaned,
      error: `${label} looks incomplete or like placeholder text. Enter a street, locality, or city (or leave blank).`,
    };
  }

  const tokens = cleaned
    .split(/[\s.,&'()/#-]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const meaningfulTokens = tokens.filter((t) => t !== 'address' && t !== 'addr');
  if (
    tokens.some((tok) => STRICT_PLACEHOLDER_WORDS.has(tok)) ||
    (meaningfulTokens.length > 0 &&
      meaningfulTokens.every(
        (tok) =>
          CONTEXTUAL_PLACEHOLDER_WORDS.has(tok) ||
          (tok.length >= 2 && REPEATED_MULTI_CHAR_TOKEN_RE.test(tok))
      ))
  ) {
    return {
      valid: false,
      provided: true,
      value: cleaned,
      error: `${label} looks like placeholder text ("${cleaned}"). Enter a real address or leave blank.`,
    };
  }

  return { valid: true, provided: true, value: cleaned, error: null };
}

export const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const GSTIN_FORMAT_RE =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const VALID_GST_STATE_CODES = new Set([
  ...Array.from({ length: 38 }, (_, idx) => String(idx + 1).padStart(2, '0')),
  '97',
]);

/**
 * Computes the 15th GSTIN check character from the first 14 characters
 * using the standard GSTN Luhn Mod-36 checksum algorithm.
 */
export function computeGstinCheckChar(first14) {
  if (typeof first14 !== 'string') return null;
  const upper = first14.trim().toUpperCase();
  if (upper.length !== 14) return null;

  let total = 0;
  for (let i = 0; i < 14; i += 1) {
    const codePoint = GSTIN_CHARS.indexOf(upper[i]);
    if (codePoint === -1) return null;
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    total += Math.floor(product / 36) + (product % 36);
  }
  const remainder = total % 36;
  const checkIndex = (36 - remainder) % 36;
  return GSTIN_CHARS[checkIndex];
}

/**
 * Pure format/state-code/checksum validator for optional GSTIN inputs.
 * Normalizes lowercase input to uppercase; never claims registration/active/verified status.
 */
export function validateOptionalGstin(raw, label = 'GSTIN') {
  if (raw === null || raw === undefined) {
    return { valid: true, provided: false, value: null, statusLabel: null, error: null };
  }
  if (typeof raw !== 'string') {
    return {
      valid: false,
      provided: true,
      value: '',
      statusLabel: 'GSTIN format looks wrong',
      error: 'GSTIN format looks wrong',
    };
  }
  if (hasControlOrInvisibleChars(raw)) {
    return {
      valid: false,
      provided: true,
      value: '',
      statusLabel: 'GSTIN format looks wrong',
      error: 'GSTIN format looks wrong',
    };
  }

  const normalized = raw.trim().toUpperCase();
  if (!normalized) {
    return { valid: true, provided: false, value: null, statusLabel: null, error: null };
  }

  if (normalized.length !== 15 || !GSTIN_FORMAT_RE.test(normalized)) {
    return {
      valid: false,
      provided: true,
      value: normalized,
      statusLabel: 'GSTIN format looks wrong',
      error: 'GSTIN format looks wrong',
      reason: `${label} must be 15 characters matching the GSTIN pattern.`,
    };
  }

  const stateCode = normalized.slice(0, 2);
  if (!VALID_GST_STATE_CODES.has(stateCode)) {
    return {
      valid: false,
      provided: true,
      value: normalized,
      statusLabel: 'GSTIN format looks wrong',
      error: 'GSTIN format looks wrong',
      reason: `${label} state code "${stateCode}" is not a valid GST state/UT code.`,
    };
  }

  const expectedCheck = computeGstinCheckChar(normalized.slice(0, 14));
  if (!expectedCheck || normalized[14] !== expectedCheck) {
    return {
      valid: false,
      provided: true,
      value: normalized,
      statusLabel: 'GSTIN format looks wrong',
      error: 'GSTIN format looks wrong',
      reason: `${label} check character does not match the GSTIN checksum.`,
    };
  }

  return {
    valid: true,
    provided: true,
    value: normalized,
    statusLabel: 'Format valid',
    error: null,
  };
}

export function findDuplicateCase(cases = [], { buyerName, supplierName, invoiceRef }) {
  const normBuyer = normalizePartyName(buyerName);
  const normSupplier = normalizePartyName(supplierName);
  const normRef = String(invoiceRef ?? '').trim().toUpperCase();
  if (!normBuyer || !normSupplier || !normRef) return null;

  return (
    (cases || []).find(
      (c) =>
        normalizePartyName(c?.buyerName) === normBuyer &&
        normalizePartyName(c?.supplierName) === normSupplier &&
        String(c?.invoiceRef ?? '').trim().toUpperCase() === normRef
    ) || null
  );
}
