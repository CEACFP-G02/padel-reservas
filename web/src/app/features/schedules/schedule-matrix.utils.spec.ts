import { Schedule } from '../../shared/models';
import {
  copyDay,
  describeRanges,
  formatRanges,
  rangesOf,
  replaceDay,
  toBarSegments,
  validateDayRanges,
} from './schedule-matrix.utils';

describe('schedule matrix utils', () => {
  const schedule: Schedule = {
    slotMinutes: 60,
    price: 14,
    weekdays: [
      { day: 'WEDNESDAY', open: '17:00', close: '22:00' },
      { day: 'MONDAY', open: '08:00', close: '14:00' },
      { day: 'WEDNESDAY', open: '08:00', close: '14:00' },
      { day: 'SUNDAY', open: '09:00', close: '14:00' },
    ],
  };

  describe('toBarSegments', () => {
    it('places a range as left/width percentages of the 07–23 scale', () => {
      expect(toBarSegments([{ open: '07:00', close: '23:00' }], 7, 23)).toEqual([
        { left: 0, width: 100 },
      ]);
      expect(toBarSegments([{ open: '15:00', close: '19:00' }], 7, 23)).toEqual([
        { left: 50, width: 25 },
      ]);
    });

    it('supports several ranges and minutes', () => {
      expect(
        toBarSegments(
          [
            { open: '08:00', close: '14:00' },
            { open: '17:30', close: '22:00' },
          ],
          7,
          23,
        ),
      ).toEqual([
        { left: 6.25, width: 37.5 },
        { left: 65.625, width: 28.125 },
      ]);
    });

    it('clips ranges to the scale edges and drops those outside it', () => {
      expect(
        toBarSegments(
          [
            { open: '06:00', close: '09:00' },
            { open: '22:00', close: '23:59' },
            { open: '05:00', close: '06:30' },
          ],
          7,
          23,
        ),
      ).toEqual([
        { left: 0, width: 12.5 },
        { left: 93.75, width: 6.25 },
      ]);
    });

    it('has no segments for a closed day', () => {
      expect(toBarSegments([], 7, 23)).toEqual([]);
    });
  });

  describe('formatRanges', () => {
    it('shortens whole hours and joins ranges with a dot', () => {
      expect(
        formatRanges([
          { open: '08:00', close: '14:00' },
          { open: '17:00', close: '22:00' },
        ]),
      ).toBe('08–14 · 17–22');
    });

    it('keeps minutes when they are not zero', () => {
      expect(formatRanges([{ open: '08:30', close: '14:00' }])).toBe('08:30–14');
    });

    it('says Cerrado for a closed day', () => {
      expect(formatRanges([])).toBe('Cerrado');
    });
  });

  describe('describeRanges', () => {
    it('spells the ranges for screen readers', () => {
      expect(describeRanges([{ open: '08:00', close: '14:00' }])).toBe('08:00–14:00');
      expect(
        describeRanges([
          { open: '08:00', close: '14:00' },
          { open: '17:00', close: '22:00' },
        ]),
      ).toBe('08:00–14:00 y 17:00–22:00');
      expect(
        describeRanges([
          { open: '08:00', close: '10:00' },
          { open: '11:00', close: '13:00' },
          { open: '17:00', close: '22:00' },
        ]),
      ).toBe('08:00–10:00, 11:00–13:00 y 17:00–22:00');
      expect(describeRanges([])).toBe('cerrado');
    });
  });

  describe('rangesOf', () => {
    it("returns a day's ranges by opening time", () => {
      expect(rangesOf(schedule, 'WEDNESDAY')).toEqual([
        { open: '08:00', close: '14:00' },
        { open: '17:00', close: '22:00' },
      ]);
      expect(rangesOf(schedule, 'FRIDAY')).toEqual([]);
      expect(rangesOf(null, 'MONDAY')).toEqual([]);
    });
  });

  describe('validateDayRanges', () => {
    it('accepts valid ranges, including touching ones, and a closed day', () => {
      expect(
        validateDayRanges(
          [
            { open: '08:00', close: '14:00' },
            { open: '14:00', close: '20:00' },
          ],
          60,
        ),
      ).toEqual([null, null]);
      expect(validateDayRanges([], 60)).toEqual([]);
    });

    it('rejects an inverted or empty range', () => {
      expect(validateDayRanges([{ open: '14:00', close: '08:00' }], 60)).toEqual([
        'La hora de fin debe ser posterior a la de inicio.',
      ]);
      expect(validateDayRanges([{ open: '08:00', close: null }], 60)).toEqual([
        'Indica la hora de inicio y la de fin.',
      ]);
    });

    it('rejects overlapping ranges', () => {
      expect(
        validateDayRanges(
          [
            { open: '08:00', close: '14:00' },
            { open: '13:00', close: '15:00' },
          ],
          60,
        ),
      ).toEqual([null, 'Se solapa con el tramo 08:00–14:00.']);
    });

    it('rejects ranges outside 07:00–23:00', () => {
      expect(validateDayRanges([{ open: '06:30', close: '10:00' }], 60)).toEqual([
        'El tramo debe estar entre las 07:00 y las 23:00.',
      ]);
      expect(validateDayRanges([{ open: '20:00', close: '23:30' }], 60)).toEqual([
        'El tramo debe estar entre las 07:00 y las 23:00.',
      ]);
    });

    it('rejects a range shorter than one slot', () => {
      expect(validateDayRanges([{ open: '10:00', close: '10:30' }], 60)).toEqual([
        'El tramo debe durar al menos un turno (60 min).',
      ]);
    });
  });

  describe('copyDay', () => {
    it("sets every weekday, Monday to Sunday, to that day's ranges, keeping slot length and price", () => {
      const copied = copyDay(schedule, 'WEDNESDAY');

      expect(copied.slotMinutes).toBe(60);
      expect(copied.price).toBe(14);
      expect(copied.weekdays).toHaveLength(14);
      expect(copied.weekdays.slice(0, 2)).toEqual([
        { day: 'MONDAY', open: '08:00', close: '14:00' },
        { day: 'MONDAY', open: '17:00', close: '22:00' },
      ]);
      expect(copied.weekdays.slice(-2)).toEqual([
        { day: 'SUNDAY', open: '08:00', close: '14:00' },
        { day: 'SUNDAY', open: '17:00', close: '22:00' },
      ]);
    });

    it('closes the whole week when the day is closed', () => {
      expect(copyDay(schedule, 'FRIDAY').weekdays).toEqual([]);
    });
  });

  describe('replaceDay', () => {
    it('replaces only that weekday, in day and time order', () => {
      expect(replaceDay(schedule, 'MONDAY', [{ open: '09:00', close: '13:00' }]).weekdays).toEqual([
        { day: 'MONDAY', open: '09:00', close: '13:00' },
        { day: 'WEDNESDAY', open: '08:00', close: '14:00' },
        { day: 'WEDNESDAY', open: '17:00', close: '22:00' },
        { day: 'SUNDAY', open: '09:00', close: '14:00' },
      ]);
    });

    it('closes the day with no ranges', () => {
      expect(replaceDay(schedule, 'SUNDAY', []).weekdays.map((r) => r.day)).not.toContain('SUNDAY');
    });
  });
});
