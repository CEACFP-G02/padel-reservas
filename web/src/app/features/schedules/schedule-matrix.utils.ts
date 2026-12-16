import { DayOfWeek, IsoTime, Schedule, WeekdayHours } from '../../shared/models';
import { DAYS } from '../schedule/schedule-labels';

/** One opening range of a day. */
export interface DayRange {
  open: IsoTime;
  close: IsoTime;
}

/** A day range as edited in a form: times may still be empty. */
export interface DayRangeDraft {
  open: IsoTime | null;
  close: IsoTime | null;
}

/** A bar segment, in percent of the scale. */
export interface BarSegment {
  left: number;
  width: number;
}

/** Column headers of the week. */
export const SHORT_DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'LUN',
  TUESDAY: 'MAR',
  WEDNESDAY: 'MIÉ',
  THURSDAY: 'JUE',
  FRIDAY: 'VIE',
  SATURDAY: 'SÁB',
  SUNDAY: 'DOM',
};

/** Fixed scale of every cell and the bounds the day editor allows. */
export const SCALE_START_HOUR = 7;
export const SCALE_END_HOUR = 23;

const minutesOf = (time: IsoTime): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/** The ranges as segments of a `startHour`–`endHour` bar, clipped to it; ranges fully outside are dropped. */
export function toBarSegments(
  ranges: DayRange[],
  startHour: number,
  endHour: number,
): BarSegment[] {
  const start = startHour * 60;
  const end = endHour * 60;
  const percent = (minutes: number) => ((minutes - start) / (end - start)) * 100;
  return ranges
    .map((range) => ({
      from: Math.max(minutesOf(range.open), start),
      to: Math.min(minutesOf(range.close), end),
    }))
    .filter(({ from, to }) => to > from)
    .map(({ from, to }) => ({ left: percent(from), width: percent(to) - percent(from) }));
}

const short = (time: IsoTime) => (time.endsWith(':00') ? time.slice(0, 2) : time);

/** Compact caption: "08–14 · 17–22", or "Cerrado". */
export function formatRanges(ranges: DayRange[]): string {
  return ranges.length
    ? ranges.map((range) => `${short(range.open)}–${short(range.close)}`).join(' · ')
    : 'Cerrado';
}

/** Spoken form for aria labels: "08:00–14:00 y 17:00–22:00", or "cerrado". */
export function describeRanges(ranges: DayRange[]): string {
  const parts = ranges.map((range) => `${range.open}–${range.close}`);
  if (parts.length === 0) {
    return 'cerrado';
  }
  return parts.length === 1
    ? parts[0]
    : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
}

/** A day's ranges of a schedule (none when there is no schedule), by opening time. */
export function rangesOf(schedule: Schedule | null, day: DayOfWeek): DayRange[] {
  return (schedule?.weekdays ?? [])
    .filter((range) => range.day === day)
    .map(({ open, close }) => ({ open, close }))
    .sort((a, b) => a.open.localeCompare(b.open));
}

/**
 * The day editor's rules: each range has both times, starts before it ends, lies within 07:00–23:00 and fits at
 * least one slot; ranges do not overlap (they may touch). One Spanish message (or null) per range.
 */
export function validateDayRanges(ranges: DayRangeDraft[], slotMinutes: number): (string | null)[] {
  const errors = ranges.map((range): string | null => {
    if (!range.open || !range.close) {
      return 'Indica la hora de inicio y la de fin.';
    }
    const open = minutesOf(range.open);
    const close = minutesOf(range.close);
    if (close <= open) {
      return 'La hora de fin debe ser posterior a la de inicio.';
    }
    if (open < SCALE_START_HOUR * 60 || close > SCALE_END_HOUR * 60) {
      return 'El tramo debe estar entre las 07:00 y las 23:00.';
    }
    if (close - open < slotMinutes) {
      return `El tramo debe durar al menos un turno (${slotMinutes} min).`;
    }
    return null;
  });

  // Sorted by opening time, a range overlaps when it opens before the latest close seen so far.
  let latest: DayRange | null = null;
  const valid = ranges
    .map((range, index) => ({ range: range as DayRange, index }))
    .filter(({ index }) => errors[index] === null)
    .sort((a, b) => minutesOf(a.range.open) - minutesOf(b.range.open));
  for (const { range, index } of valid) {
    if (latest && minutesOf(range.open) < minutesOf(latest.close)) {
      errors[index] = `Se solapa con el tramo ${latest.open}–${latest.close}.`;
    }
    if (!latest || minutesOf(range.close) > minutesOf(latest.close)) {
      latest = range;
    }
  }
  return errors;
}

const inWeekOrder = (a: WeekdayHours, b: WeekdayHours) =>
  DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.open.localeCompare(b.open);

/** The schedule with every weekday, Monday to Sunday, set to `day`'s ranges (all closed when it is closed). */
export function copyDay(schedule: Schedule, day: DayOfWeek): Schedule {
  const ranges = rangesOf(schedule, day);
  return {
    ...schedule,
    weekdays: DAYS.flatMap((weekday) => ranges.map((range) => ({ day: weekday, ...range }))),
  };
}

/** The schedule with only `day`'s ranges replaced (none closes it). */
export function replaceDay(schedule: Schedule, day: DayOfWeek, ranges: DayRange[]): Schedule {
  const others = schedule.weekdays.filter((range) => range.day !== day);
  const weekdays = [...others, ...ranges.map(({ open, close }) => ({ day, open, close }))].sort(
    inWeekOrder,
  );
  return { ...schedule, weekdays };
}
