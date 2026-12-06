/**
 * Deterministically parses a printed INR amount string (e.g. "2,00,000.00", "₹1,80,000")
 * into exact integer paise without floating-point arithmetic.
 */
export function parsePrintedAmountToPaise(rawAmount) {
  if (rawAmount === null || rawAmount === undefined) {
    return { valid: false, paise: null, reason: 'missing_amount' };
  }

  const trimmed = String(rawAmount)
    .replace(/^(?:INR|Rs\.?|₹)\s*/i, '')
    .replace(/\s*(?:\/-|only)\s*$/i, '')
    .trim();

  if (!trimmed) {
    return { valid: false, paise: null, reason: 'empty_amount' };
  }

  // Strictly match plain digits or valid comma-grouped integers with up to 2 decimal places.
  const validGroupedPattern =
    /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/;

  if (!validGroupedPattern.test(trimmed)) {
    return { valid: false, paise: null, reason: 'unparseable_amount' };
  }

  const normalized = trimmed.replace(/,/g, '');
  const [wholePart, fracPart = ''] = normalized.split('.');
  const rupees = Number.parseInt(wholePart, 10);
  if (!Number.isSafeInteger(rupees) || rupees < 0) {
    return { valid: false, paise: null, reason: 'overflow_amount' };
  }

  const paiseFraction = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  const totalPaise = rupees * 100 + paiseFraction;
  if (!Number.isSafeInteger(totalPaise)) {
    return { valid: false, paise: null, reason: 'overflow_amount' };
  }

  return { valid: true, paise: totalPaise, reason: null };
}
