function pad2(n) {
  return String(n).padStart(2, '0');
}

function normalizeDateInput(date) {
  if (
    date &&
    typeof date.getFullYear === 'function' &&
    typeof date.getTime === 'function'
  ) {
    return date;
  }
  return new Date(date);
}

/**
 * Formats a Date instance into the browser's local calendar date YYYY-MM-DD.
 * Never uses UTC slicing (e.g. avoids returning previous UTC day at 01:30 IST).
 */
export function toLocalDateISO(date = new Date()) {
  const d = normalizeDateInput(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Returns the browser's current local calendar date as YYYY-MM-DD.
 */
export function todayLocalISO(now = new Date()) {
  return toLocalDateISO(now);
}

/**
 * Returns a local ISO-8601 timestamp string preserving local calendar date and clock time.
 */
export function nowLocalTimestamp(now = new Date()) {
  const d = normalizeDateInput(now);
  const datePart = toLocalDateISO(d);
  const timePart = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  const offsetMinutes = -d.getTimezoneOffset();
  if (offsetMinutes === 0) {
    return `${datePart}T${timePart}Z`;
  }
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const offH = pad2(Math.trunc(abs / 60));
  const offM = pad2(abs % 60);
  return `${datePart}T${timePart}${sign}${offH}:${offM}`;
}

/**
 * Adds integer calendar days to a YYYY-MM-DD local date without UTC conversion drift.
 */
export function addDaysLocalISO(baseDateISO, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(baseDateISO || '').trim());
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  d.setDate(d.getDate() + (Number.isFinite(days) ? Math.trunc(days) : 0));
  return toLocalDateISO(d);
}

/**
 * Formats a stored timestamp (UTC ISO, local ISO, or YYYY-MM-DD) for display in local time.
 */
export function formatTimestampLocal(ts, { includeTime = true } = {}) {
  if (!ts) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(ts))) {
    return String(ts);
  }
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  const dateStr = toLocalDateISO(d);
  if (!includeTime) return dateStr;
  return `${dateStr} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
