const INR_GROUPER = new Intl.NumberFormat('en-IN');

/**
 * Validates that a numeric value is a safe integer paise figure.
 */
export function assertIntegerPaise(value, fieldName = 'amountPaise') {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new RangeError(`${fieldName} must be a safe integer paise amount (received ${String(value)})`);
  }
  return value;
}

/**
 * Deterministic half-up integer rounding to nearest paise (never uses float currency arithmetic afterwards).
 */
export function roundHalfUpPaise(numericValue) {
  if (typeof numericValue !== 'number' || !Number.isFinite(numericValue)) {
    throw new RangeError(`Cannot round non-finite value to paise: ${String(numericValue)}`);
  }
  const sign = numericValue < 0 ? -1 : 1;
  return sign * Math.floor(Math.abs(numericValue) + 0.5);
}

/**
 * Parses a human-entered INR rupee string (e.g. "2,00,000", "₹1,234.50", "19.995")
 * cleanly into integer paise without floating-point binary representation error.
 * Returns null if input is invalid or negative.
 */
export function parseRupeesToPaise(input) {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return null;
    return parseRupeesToPaise(input.toString());
  }

  const cleaned = String(input).replace(/[₹,\s]/g, '').trim();
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }

  const [wholePart, fracPart = ''] = cleaned.split('.');
  const rupeesInt = Number.parseInt(wholePart, 10);
  if (!Number.isSafeInteger(rupeesInt)) return null;

  const firstTwo = Number.parseInt(fracPart.slice(0, 2).padEnd(2, '0'), 10);
  const thirdDigit = fracPart.length >= 3 ? Number.parseInt(fracPart[2], 10) : 0;

  let paise = rupeesInt * 100 + firstTwo + (thirdDigit >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(paise)) return null;
  return paise;
}

/**
 * Formats integer paise in strict Indian numbering (en-IN).
 * Displays decimal paise only when non-zero (unless alwaysShowPaise is true).
 */
export function formatINR(paise, { showPaiseIfNonZero = true, alwaysShowPaise = false } = {}) {
  if (paise === null || paise === undefined) {
    return 'Not established';
  }
  const safePaise = assertIntegerPaise(paise, 'formatINR.paise');
  const sign = safePaise < 0 ? '− ' : '';
  const absPaise = Math.abs(safePaise);
  const wholeRupees = Math.trunc(absPaise / 100);
  const remPaise = absPaise % 100;

  const groupedRupees = INR_GROUPER.format(wholeRupees);
  if (alwaysShowPaise || (showPaiseIfNonZero && remPaise !== 0)) {
    return `${sign}₹${groupedRupees}.${String(remPaise).padStart(2, '0')}`;
  }
  return `${sign}₹${groupedRupees}`;
}
