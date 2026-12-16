import { IsoDate, IsoDateTime, IsoTime, PageRequest } from './common';
import { BookingStatus } from './enums';

export interface TimeRange {
  start: IsoTime;
  end: IsoTime;
}

export interface BookingSlot extends TimeRange {
  price: number;
}

export interface Booking {
  id: number;
  courtId: number;
  courtName: string;
  userId: number;
  userName: string;
  date: IsoDate;
  status: BookingStatus;
  totalPrice: number;
  createdAt: IsoDateTime;
  slots: BookingSlot[];
  /** What cancelling it gave back; absent when nothing was refunded (docs/api.md, "Cancel"). */
  refund?: BookingRefund;
}

/** Credits back to the client's ledger and money back to the card; `reference` is null without money. */
export interface BookingRefund {
  credits: number;
  amount: number;
  reference: string | null;
  refundedAt: IsoDateTime;
}

/** Manual booking by the owner on behalf of a client (`clientId` is required for OWNER). */
export interface CreateBookingRequest {
  courtId: number;
  date: IsoDate;
  slots: TimeRange[];
  clientId: number;
}

/** `courtId` omitted keeps the current court. */
export interface RescheduleBookingRequest {
  courtId?: number;
  date: IsoDate;
  slots: TimeRange[];
}

/** A slot a booking can be moved to: `current` = one of its own slots (free for itself). */
export interface RescheduleSlot extends TimeRange {
  available: boolean;
  current: boolean;
}

export interface BookingFilters extends PageRequest {
  date?: IsoDate;
  courtId?: number;
  userId?: number;
  status?: BookingStatus;
}
