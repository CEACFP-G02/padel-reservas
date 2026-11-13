import { Booking, BookingStatus } from '../../shared/models';

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  [BookingStatus.CONFIRMED]: 'Confirmada',
  [BookingStatus.CANCELLED]: 'Cancelada',
  [BookingStatus.COMPLETED]: 'Completada',
};

/** First start – last end of a booking's consecutive slots, e.g. `18:00–20:00`. */
export function bookingTimeRange(booking: Pick<Booking, 'slots'>): string {
  const starts = booking.slots.map((slot) => slot.start).sort();
  const ends = booking.slots.map((slot) => slot.end).sort();
  return starts.length ? `${starts[0]}–${ends[ends.length - 1]}` : '';
}
