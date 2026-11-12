import {
  addDays,
  daysOfMonth,
  lastMonthsRange,
  monthLabel,
  monthRange,
  todayIso,
} from './stats-dates.utils';

describe('stats date helpers', () => {
  const local = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12, 0);

  describe('monthRange', () => {
    it('spans the first to the last day of the month', () => {
      expect(monthRange(local(2026, 11, 12))).toEqual({ from: '2026-11-01', to: '2026-11-30' });
      expect(monthRange(local(2026, 12, 31))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    });

    it('knows February in leap and common years', () => {
      expect(monthRange(local(2028, 2, 10))).toEqual({ from: '2028-02-01', to: '2028-02-29' });
      expect(monthRange(local(2027, 2, 10))).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    });
  });

  describe('lastMonthsRange', () => {
    it('starts on the first day of the month 23 months back and ends with the current month', () => {
      expect(lastMonthsRange(local(2026, 11, 12), 24)).toEqual({
        from: '2024-12-01',
        to: '2026-11-30',
      });
    });

    it('crosses year boundaries', () => {
      expect(lastMonthsRange(local(2026, 1, 31), 24)).toEqual({
        from: '2024-02-01',
        to: '2026-01-31',
      });
      expect(lastMonthsRange(local(2026, 3, 15), 3)).toEqual({
        from: '2026-01-01',
        to: '2026-03-31',
      });
      expect(lastMonthsRange(local(2026, 2, 1), 3)).toEqual({
        from: '2025-12-01',
        to: '2026-02-28',
      });
    });
  });

  describe('monthLabel', () => {
    it('shows the Spanish short month and two-digit year', () => {
      expect(monthLabel('2025-11')).toBe('nov 25');
      expect(monthLabel('2025-12')).toBe('dic 25');
      expect(monthLabel('2026-01')).toBe('ene 26');
      expect(monthLabel('2026-08')).toBe('ago 26');
    });
  });

  describe('days', () => {
    it('lists every ISO day of the month', () => {
      const days = daysOfMonth(local(2026, 2, 20));

      expect(days).toHaveLength(28);
      expect(days[0]).toBe('2026-02-01');
      expect(days[27]).toBe('2026-02-28');
    });

    it('adds days across months and years', () => {
      expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
      expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
      expect(addDays('2026-11-12', 0)).toBe('2026-11-12');
    });

    it("gives today's local ISO date", () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 10, 12, 23, 30));
      try {
        expect(todayIso()).toBe('2026-11-12');
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
