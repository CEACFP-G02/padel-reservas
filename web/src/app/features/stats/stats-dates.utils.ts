import { IsoDate } from '../../shared/models';
import { toIsoDate } from '../../shared/util/date';

/** An inclusive ISO date range. */
export interface DateRange {
  from: IsoDate;
  to: IsoDate;
}

const SHORT_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

/** Local date of an ISO date (noon, so no daylight-saving edge can move it to another day). */
const parse = (iso: IsoDate): Date => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
};

/** First to last day of `date`'s month. */
export function monthRange(date: Date): DateRange {
  return {
    from: toIsoDate(new Date(date.getFullYear(), date.getMonth(), 1)),
    to: toIsoDate(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
  };
}

/** The last `months` months ending with `date`'s: from the 1st of the oldest to the end of the current one. */
export function lastMonthsRange(date: Date, months: number): DateRange {
  return {
    from: toIsoDate(new Date(date.getFullYear(), date.getMonth() - (months - 1), 1)),
    to: monthRange(date).to,
  };
}

/** `2025-11` → `nov 25`. */
export function monthLabel(period: string): string {
  const [year, month] = period.split('-');
  return `${SHORT_MONTHS[Number(month) - 1]} ${year.slice(2)}`;
}

/** Every ISO day of `date`'s month, in order. */
export function daysOfMonth(date: Date): IsoDate[] {
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Array.from({ length: last }, (_, i) =>
    toIsoDate(new Date(date.getFullYear(), date.getMonth(), i + 1)),
  );
}

/** `iso` moved by `days` (negative goes back). */
export function addDays(iso: IsoDate, days: number): IsoDate {
  const date = parse(iso);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

export function todayIso(): IsoDate {
  return toIsoDate(new Date());
}

/** The local `Date` of an ISO date, for date pickers. */
export function fromIsoDate(iso: IsoDate): Date {
  return parse(iso);
}
