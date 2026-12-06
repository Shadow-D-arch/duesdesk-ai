/**
 * Masks sensitive contact and banking PII prior to sending document text
 * to external extraction models, while preserving business evidence such as
 * INR amounts, dates, and document/transaction reference IDs.
 */
export function redactDocumentText(inputText) {
  if (typeof inputText !== 'string' || !inputText) {
    return '';
  }

  let text = inputText;

  // 1. Email addresses
  text = text.replace(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    '[REDACTED_EMAIL]'
  );

  // 2. Indian IFSC codes (4 uppercase letters + '0' + 6 alphanumeric chars)
  text = text.replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, '[REDACTED_IFSC]');

  // 3. Labelled bank account numbers (preserve label, mask numeric identifier)
  text = text.replace(
    /(\b(?:A\/C|Acc(?:ount)?|Acct)\s*(?:No\.?|Number|#)?\s*[:#-]?\s*)(\d[\d\s-]{6,18}\d)\b/gi,
    '$1[REDACTED_ACCOUNT]'
  );

  // 4. Labelled phone / telephone / mobile numbers
  text = text.replace(
    /(\b(?:Phone|Ph|Tel|Telephone|Mobile|Mob|Contact)\s*(?:No\.?)?\s*[:#-]?\s*)(\+?\d[\d\s()-]{7,16}\d)/gi,
    '$1[REDACTED_PHONE]'
  );

  // 5. Standalone unlabelled +91 / 10-digit Indian mobile numbers (avoid masking amounts/dates/IDs)
  text = text.replace(
    /(?<![\d.,₹/-])(?:\+91[\s-]?)[6-9]\d{4}[\s-]?\d{5}\b/g,
    '[REDACTED_PHONE]'
  );
  text = text.replace(
    /(?<![\d.,₹/-])[6-9]\d{4}[\s-]\d{5}\b/g,
    '[REDACTED_PHONE]'
  );

  // 6. Unlabelled long numeric bank account strings (11-18 contiguous digits)
  text = text.replace(/(?<![\d.,₹-])\b\d{11,18}\b/g, '[REDACTED_ACCOUNT]');

  return text;
}
