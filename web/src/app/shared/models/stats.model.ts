import { IsoDate, IsoTime } from './common';

/** `GET /stats/occupancy` — see docs/api.md#stats--apiv1stats. */
export type OccupancyGroupBy = 'day' | 'month';

export interface OccupancyItem {
  /** `YYYY-MM-DD` (day) or `YYYY-MM` (month). */
  period: string;
  availableSlots: number;
  bookedSlots: number;
  /** 0–1, 3 decimals. */
  occupancy: number;
}

export interface OccupancyStats {
  groupBy: OccupancyGroupBy;
  from: IsoDate;
  to: IsoDate;
  items: OccupancyItem[];
}

export interface OccupancyQuery {
  from: IsoDate;
  to: IsoDate;
  groupBy: OccupancyGroupBy;
  courtId?: number;
}

/** `GET /stats/occupancy/day`. */
export type CourtSlotStatus = 'BOOKED' | 'FREE' | 'BLOCKED' | 'CLOSED';

export interface CourtSlotState {
  courtId: number;
  name: string;
  status: CourtSlotStatus;
}

export interface SlotOccupancy {
  start: IsoTime;
  end: IsoTime;
  openCourts: number;
  bookedCourts: number;
  courts: CourtSlotState[];
}

export interface DayOccupancy {
  date: IsoDate;
  totalAvailable: number;
  totalBooked: number;
  slots: SlotOccupancy[];
}
