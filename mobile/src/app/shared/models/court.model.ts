import { IsoTime, PageRequest } from './common';
import { CourtType } from './enums';

export interface Court {
  id: number;
  name: string;
  type: CourtType;
  indoor: boolean;
  active: boolean;
}

export interface CourtQuery extends PageRequest {
  type?: CourtType;
  active?: boolean;
}

export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

/** One opening range of a weekday; a day may have several, days not listed are closed. */
export interface OpeningHours {
  day: DayOfWeek;
  open: IsoTime;
  close: IsoTime;
}

/** `GET /courts/{id}/schedule`: slot length, price of one slot (EUR) and weekly opening hours. */
export interface Schedule {
  slotMinutes: number;
  price: number;
  weekdays: OpeningHours[];
}
