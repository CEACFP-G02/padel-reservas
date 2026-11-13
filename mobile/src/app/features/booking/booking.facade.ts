import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
  ApiError,
  Booking,
  BookingStatus,
  CreateBookingRequest,
  IsoDate,
  MyBookingsQuery,
  TimeRange,
} from '../../shared/models';
import { PaymentError, PaymentFailureKind } from '../../shared/payment/payment-error';
import { PaymentCard, PaymentProgressService, PaymentResult } from '../../shared/payment/payment-progress.service';
import { BookingApi } from './booking.api';

/** Spanish messages for the documented POST /bookings rejections (the API's own messages are in English). */
const BOOKING_ERRORS: Record<number, string> = {
  400: 'Ese turno ya no se puede reservar. Vuelve a buscar.',
  402: 'Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.',
  404: 'Esa pista ya no está disponible. Vuelve a buscar.',
  409: 'Ese turno ya no está libre en esa pista. Vuelve a buscar.',
};

/** Spanish message for a failed POST /bookings: the payment 400/404 are told apart by the API's message. */
function createErrorOf(status: number, message: string): string {
  if (status === 400 && message.startsWith('paymentMethodId is required')) {
    return 'No tienes créditos suficientes: elige una tarjeta para pagar el importe.';
  }
  if (status === 404 && message.startsWith('Payment method')) {
    return 'Esa tarjeta ya no está disponible. Elige otra.';
  }
  return BOOKING_ERRORS[status] ?? 'No se pudo crear la reserva.';
}

/** Short Spanish reason for one court of a group that could not be booked. */
function reasonOf(status: number, message: string): string {
  if (status === 409) {
    return 'Pista ocupada';
  }
  if (status === 402) {
    return 'Pago rechazado';
  }
  if (status === 404) {
    return message.startsWith('Payment method') ? 'Tarjeta no disponible' : 'Pista no disponible';
  }
  if (status === 400) {
    return message.startsWith('paymentMethodId is required') ? 'Falta una tarjeta' : 'Turno no disponible';
  }
  return 'No se pudo reservar';
}

const NOT_ATTEMPTED = 'No se ha intentado';

/** Several courts, the same date and slots: one POST /bookings per court, sent in the order of `courtIds`. */
export interface BookingGroupRequest {
  courtIds: number[];
  date: IsoDate;
  slots: TimeRange[];
  paymentMethodId?: number;
  /** Expected card charge of the whole group; when above 0 the sequence runs inside the bank progress. */
  charge?: { amount: number; method: PaymentCard | null };
}

/** One court of a group: its booking, or why it was not booked. */
export interface CourtBookingResult {
  courtId: number;
  booking: Booking | null;
  reason: string | null;
}

export interface BookingGroupOutcome {
  /** One per requested court, in order; the ones after a failure were not attempted. */
  results: CourtBookingResult[];
  booked: Booking[];
  /** What was actually paid, summed from the bookings' `payment`. */
  creditsUsed: number;
  amountCharged: number;
  /** How the bank progress ended; `null` when no money was due. */
  paymentStatus: PaymentResult<unknown>['status'] | null;
  /** Why the group stopped, in Spanish; `null` when every court was booked. */
  error: string | null;
}

type Attempt = { booking: Booking } | { booking: null; status: number; message: string };

const TOO_LATE_TO_CANCEL =
  'Ya no puedes cancelar esta reserva: solo se puede cancelar hasta 24 horas antes de que empiece.';

/** Spanish message for a failed DELETE /bookings/{id}. Both 409s are documented: min notice and not CONFIRMED. */
function cancelErrorOf(err: unknown): string {
  if (!(err instanceof HttpErrorResponse)) {
    return 'No se pudo cancelar la reserva.';
  }
  if (err.status === 409) {
    const message = (err.error as ApiError | null)?.message ?? '';
    return /^Booking \d+ is /.test(message) ? 'Esta reserva ya no está confirmada.' : TOO_LATE_TO_CANCEL;
  }
  if (err.status === 404) {
    return 'No se encontró la reserva.';
  }
  return 'No se pudo cancelar la reserva.';
}

/** CLIENT use cases on the client's own bookings. */
@Injectable({ providedIn: 'root' })
export class BookingFacade {
  private readonly api = inject(BookingApi);
  private readonly payment = inject(PaymentProgressService);

  private readonly _myBookings = signal<Booking[]>([]);
  private readonly _selected = signal<Booking | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _slotTaken = signal(false);
  private readonly _failureKind = signal<PaymentFailureKind | null>(null);

  readonly myBookings = this._myBookings.asReadonly();
  readonly selected = this._selected.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  /** The last createBooking failed because the slot was taken meanwhile (409): refresh availability. */
  readonly slotTaken = this._slotTaken.asReadonly();
  /**
   * Kind of the last createBooking failure: a declined card (402), a request refused before charging
   * (400/404/409), or anything else.
   */
  readonly failureKind = this._failureKind.asReadonly();

  /**
   * UC: Create booking (for self) on one court, paid credit first and then with `paymentMethodId` for the rest.
   * Resolves to `null` on failure, with `error` set.
   */
  async createBooking(request: CreateBookingRequest): Promise<Booking | null> {
    this._loading.set(true);
    try {
      return (await this.attempt(request)).booking;
    } finally {
      this._loading.set(false);
    }
  }

  /**
   * UC: Create booking on several courts at once: one booking per court, sent one after the other so the server
   * pays the first ones with the credits. Stops at the first failure and keeps the bookings already made (they are
   * valid on their own). Money due goes through one bank progress for the whole group. Never rejects; after a
   * failure `error`, `slotTaken` and `failureKind` describe it, as for createBooking.
   */
  async bookMany(group: BookingGroupRequest): Promise<BookingGroupOutcome> {
    this._loading.set(true);
    let results: CourtBookingResult[] = [];
    const sequence = async (): Promise<CourtBookingResult[]> => {
      results = group.courtIds.map((courtId) => ({ courtId, booking: null, reason: NOT_ATTEMPTED }));
      for (const [i, courtId] of group.courtIds.entries()) {
        const attempt = await this.attempt({
          courtId,
          date: group.date,
          slots: group.slots,
          ...(group.paymentMethodId !== undefined && { paymentMethodId: group.paymentMethodId }),
        });
        results[i] = attempt.booking
          ? { courtId, booking: attempt.booking, reason: null }
          : { courtId, booking: null, reason: reasonOf(attempt.status, attempt.message) };
        if (!attempt.booking) {
          break;
        }
      }
      return results;
    };
    try {
      let paymentStatus: BookingGroupOutcome['paymentStatus'] = null;
      if (group.charge && group.charge.amount > 0) {
        const result = await this.payment.run({ ...group.charge, action: () => this.paidSequence(sequence) });
        paymentStatus = result.status;
      } else {
        await sequence();
      }
      return this.outcomeOf(results, paymentStatus);
    } finally {
      this._loading.set(false);
    }
  }

  /**
   * The sequence as a bank-progress action: a failure before any booking is the payment's own failure (declined,
   * rejected…), a failure after some bookings closes the progress by itself so the group result can tell the rest.
   */
  private async paidSequence(sequence: () => Promise<CourtBookingResult[]>): Promise<CourtBookingResult[]> {
    const results = await sequence();
    const failed = results.find((result) => !result.booking);
    if (!failed) {
      return results;
    }
    const message = this._error() ?? 'No se pudo crear la reserva.';
    throw new PaymentError(results[0].booking ? 'rejected' : (this._failureKind() ?? 'failed'), message);
  }

  private outcomeOf(results: CourtBookingResult[], paymentStatus: BookingGroupOutcome['paymentStatus']): BookingGroupOutcome {
    const booked = results.flatMap((result) => (result.booking ? [result.booking] : []));
    const sum = (pick: (booking: Booking) => number) =>
      Math.round(booked.reduce((acc, booking) => acc + pick(booking), 0) * 100) / 100;
    return {
      results,
      booked,
      creditsUsed: sum((booking) => booking.payment?.creditsUsed ?? 0),
      amountCharged: sum((booking) => booking.payment?.amountCharged ?? 0),
      paymentStatus,
      error: booked.length === results.length ? null : this._error(),
    };
  }

  /** One POST /bookings; a failure sets `error`, `slotTaken` and `failureKind`. */
  private async attempt(request: CreateBookingRequest): Promise<Attempt> {
    this._error.set(null);
    this._slotTaken.set(false);
    this._failureKind.set(null);
    try {
      const booking = await firstValueFrom(this.api.create(request));
      this._myBookings.update((bookings) => [booking, ...bookings]);
      return { booking };
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0;
      const message = err instanceof HttpErrorResponse ? ((err.error as ApiError | null)?.message ?? '') : '';
      this._slotTaken.set(status === 409);
      this._failureKind.set(status === 402 ? 'declined' : [400, 404, 409].includes(status) ? 'rejected' : 'failed');
      this._error.set(createErrorOf(status, message));
      return { booking: null, status, message };
    }
  }

  /** UC: Get my bookings (GET /me/bookings, most recent first). */
  async getMyBookings(query: MyBookingsQuery = {}): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      this._myBookings.set((await firstValueFrom(this.api.myBookings(query))).content);
    } catch {
      this._myBookings.set([]);
      this._error.set('No se pudieron cargar tus reservas.');
    } finally {
      this._loading.set(false);
    }
  }

  /** UC: Get booking (own only; someone else's is a 404, like a missing one). */
  async getBooking(id: number): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    this._selected.set(null);
    try {
      this._selected.set(await firstValueFrom(this.api.get(id)));
    } catch (err) {
      this._error.set(
        err instanceof HttpErrorResponse && err.status === 404 ? 'No se encontró la reserva.' : 'No se pudo cargar la reserva.',
      );
    } finally {
      this._loading.set(false);
    }
  }

  /**
   * UC: Cancel booking. The server enforces the 24-hour min-notice rule (409).
   * Resolves to `false` on failure, with `error` set in Spanish.
   */
  async cancelBooking(id: number): Promise<boolean> {
    this._loading.set(true);
    this._error.set(null);
    try {
      await firstValueFrom(this.api.cancel(id));
    } catch (err) {
      this._error.set(cancelErrorOf(err));
      return false;
    } finally {
      this._loading.set(false);
    }
    const cancel = (booking: Booking): Booking =>
      booking.id === id ? { ...booking, status: BookingStatus.CANCELLED } : booking;
    this._myBookings.update((bookings) => bookings.map(cancel));
    this._selected.update((booking) => booking && cancel(booking));
    return true;
  }
}
