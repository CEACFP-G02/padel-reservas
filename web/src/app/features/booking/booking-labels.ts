import { Booking, BookingRefund, BookingStatus } from '../../shared/models';

const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

/** `14` → `14,00 €`. */
export function formatEur(amount: number): string {
  return EUR.format(amount);
}

/** `1 crédito y 14,00 €`; empty when nothing was refunded. */
export function refundSummary(refund: BookingRefund | null | undefined): string {
  const parts: string[] = [];
  if (refund?.credits) {
    parts.push(`${refund.credits} ${refund.credits === 1 ? 'crédito' : 'créditos'}`);
  }
  if (refund?.amount) {
    parts.push(formatEur(refund.amount));
  }
  return parts.join(' y ');
}

/** Snackbar after a cancel, from the refund of the cancel response. */
export function cancelledMessage(refund: BookingRefund | null | undefined): string {
  const summary = refundSummary(refund);
  return summary ? `Reserva cancelada · devueltos ${summary}` : 'Reserva cancelada';
}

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
