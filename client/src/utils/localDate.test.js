import { describe, expect, it } from 'vitest';
import {
  addDaysLocalISO,
  formatTimestampLocal,
  nowLocalTimestamp,
  todayLocalISO,
  toLocalDateISO,
} from './localDate.js';

function createSimulatedISTDate(utcIso, istYear, istMonth, istDay, istHour, istMin) {
  // Simulates a browser running in IST (+05:30 => getTimezoneOffset() === -330)
  // even if the test runner host timezone differs.
  const realUtc = new Date(utcIso);
  return {
    getTime: () => realUtc.getTime(),
    getFullYear: () => istYear,
    getMonth: () => istMonth - 1,
    getDate: () => istDay,
    getHours: () => istHour,
    getMinutes: () => istMin,
    getSeconds: () => 0,
    getTimezoneOffset: () => -330,
    toISOString: () => realUtc.toISOString(),
  };
}

describe('localDate — browser local YYYY-MM-DD and IST midnight safety', () => {
  it('returns 2026-12-06 at 01:30 IST instead of UTC yesterday (2026-12-05)', () => {
    const simulatedIst0130 = createSimulatedISTDate(
      '2026-12-05T20:00:00.000Z',
      2026,
      12,
      6,
      1,
      30
    );

    // Raw UTC slice would wrongly say 2026-12-05:
    expect(simulatedIst0130.toISOString().slice(0, 10)).toBe('2026-12-05');

    // Local helpers strictly return local calendar date 2026-12-06:
    expect(todayLocalISO(simulatedIst0130)).toBe('2026-12-06');
    expect(toLocalDateISO(simulatedIst0130)).toBe('2026-12-06');
    expect(nowLocalTimestamp(simulatedIst0130)).toBe('2026-12-06T01:30:00+05:30');
    expect(nowLocalTimestamp(simulatedIst0130).slice(0, 10)).toBe('2026-12-06');
  });

  it('adds calendar days cleanly without UTC drift across month/year boundaries', () => {
    expect(addDaysLocalISO('2026-12-06', 5)).toBe('2026-12-11');
    expect(addDaysLocalISO('2026-12-29', 5)).toBe('2027-01-03');
    expect(addDaysLocalISO('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('formats plain dates and local timestamps cleanly', () => {
    expect(formatTimestampLocal('2026-12-06')).toBe('2026-12-06');
    const localTs = nowLocalTimestamp(new Date(2026, 11, 6, 9, 15, 0));
    expect(formatTimestampLocal(localTs)).toBe('2026-12-06 09:15');
    expect(formatTimestampLocal(localTs, { includeTime: false })).toBe('2026-12-06');
  });
});
