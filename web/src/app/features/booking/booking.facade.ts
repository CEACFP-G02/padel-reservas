import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import {
  ApiError,
  Booking,
  BookingFilters,
  Client,
  Court,
  CreateBookingRequest,
  IsoDate,
  PageMeta,
  RescheduleBookingRequest,
  RescheduleSlot,
} from '../../shared/models';
import { CourtApi } from '../court/court.api';
import { UserApi } from '../user/user.api';
import { whenClubSwitches } from '../../core/club/club-switch';
import { formatEur } from './booking-labels';
import { BookingApi } from './booking.api';

/** Why the booking detail could not be shown. */
export type BookingDetailError = 'not-found' | 'failed';

/** A failed booking write, with a Spanish message for the UI. */
export class BookingError extends Error {
  /** `slotTaken`: a create failed because the slot was booked meanwhile (409), so the grid is stale. */
  constructor(
    message: string,
    readonly slotTaken = false,
  ) {
    super(message);
  }
}

/** Maps the documented create errors (docs/api.md#bookings--apiv1bookings) to Spanish. */
function createErrorOf(error: unknown): BookingError {
  const status = statusOf(error);
  if (status === 409) {
    return new BookingError('Ese turno acaba de ocuparse en esta pista. Elige otro.', true);
  }
  if (status === 400) {
    const message = ((error as HttpErrorResponse).error as ApiError | null)?.message ?? '';
    return new BookingError(
      /^Client \d+ is inactive$/.test(message)
        ? 'El cliente está dado de baja. Reactívalo en Clientes antes de reservar.'
        : 'Ese turno ya no se puede reservar (ya ha empezado o está fuera del horario).',
    );
  }
  if (status === 404) {
    return new BookingError('La pista o el cliente ya no existen.');
  }
  return new BookingError('No se pudo crear la reserva.');
}

/** Maps the documented cancel errors (docs/api.md#bookings--apiv1bookings) to Spanish. */
function cancelErrorOf(error: unknown): BookingError {
  const status = statusOf(error);
  if (status === 409) {
    return new BookingError('La reserva ya no está confirmada; no se puede cancelar.');
  }
  if (status === 400) {
    return new BookingError('La reserva no se puede cancelar.');
  }
  if (status === 404) {
    return new BookingError('La reserva ya no existe.');
  }
  return new BookingError('No se pudo cancelar la reserva.');
}

/** The reschedule 400 for a paid booking whose new slots cost something else (rescheduling never moves money). */
const PRICE_CHANGE = /^The new slots cost ([\d.]+) but the booking paid ([\d.]+)/;

/** Maps the documented reschedule errors (docs/api.md#bookings--apiv1bookings) to Spanish. */
function rescheduleErrorOf(error: unknown): BookingError {
  const status = statusOf(error);
  if (status === 409) {
    const message = ((error as HttpErrorResponse).error as ApiError | null)?.message ?? '';
    return /^Booking \d+ is /.test(message)
      ? new BookingError('La reserva ya no está confirmada; no se puede reprogramar.')
      : new BookingError('Ese turno acaba de ocuparse en esta pista. Elige otro.', true);
  }
  if (status === 400) {
    const message = ((error as HttpErrorResponse).error as ApiError | null)?.message ?? '';
    const price = PRICE_CHANGE.exec(message);
    if (price) {
      return new BookingError(
        `Los turnos nuevos cuestan ${formatEur(Number(price[1]))} y la reserva pagó ${formatEur(Number(price[2]))}: ` +
          'al reprogramar no se cobra ni se devuelve dinero. Elige turnos del mismo importe.',
      );
    }
    return new BookingError(
      'Esos turnos no se pueden reservar (ya han empezado, están fuera del horario o no son consecutivos).',
    );
  }
  if (status === 404) {
    return new BookingError('La reserva ya no existe.');
  }
  return new BookingError('No se pudo reprogramar la reserva.');
}

function statusOf(error: unknown): number | undefined {
  return error instanceof HttpErrorResponse ? error.status : undefined;
}

/** Resolves with the value, or `null` when the request fails. */
async function orNull<T>(source: Observable<T>): Promise<T | null> {
  try {
    return await firstValueFrom(source);
  } catch {
    return null;
  }
}

/** OWNER use cases on bookings. */
@Injectable({ providedIn: 'root' })
export class BookingFacade {
  private readonly api = inject(BookingApi);
  private readonly users = inject(UserApi);
  private readonly courts = inject(CourtApi);

  private readonly _bookings = signal<Booking[]>([]);
  private readonly _page = signal<PageMeta | null>(null);
  private readonly _selected = signal<Booking | null>(null);
  private readonly _filters = signal<BookingFilters>({});
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _selectedClient = signal<Client | null>(null);
  private readonly _selectedCourt = signal<Court | null>(null);
  private readonly _detailLoading = signal(false);
  private readonly _detailError = signal<BookingDetailError | null>(null);
  /** Id of the latest getBooking, so an older response never overwrites a newer one. */
  private detailRequest: number | null = null;

  readonly bookings = this._bookings.asReadonly();
  readonly page = this._page.asReadonly();
  readonly selected = this._selected.asReadonly();
  readonly filters = this._filters.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  /** Client and court of the selected booking; `null` while loading or when they cannot be read. */
  readonly selectedClient = this._selectedClient.asReadonly();
  readonly selectedCourt = this._selectedCourt.asReadonly();
  readonly detailLoading = this._detailLoading.asReadonly();
  readonly detailError = this._detailError.asReadonly();

  constructor() {
    whenClubSwitches(() => this.onClubSwitch());
  }

  /** Forgets the booking shown in detail, with its client and court, of the previous club. */
  onClubSwitch(): void {
    this._selected.set(null);
    this._selectedClient.set(null);
    this._selectedCourt.set(null);
  }

  /** UC: List bookings (date, court, client, status filters + pagination). */
  async listBookings(filters: BookingFilters = {}): Promise<void> {
    this._filters.set(filters);
    this._loading.set(true);
    this._error.set(null);
    try {
      const { content, ...meta } = await firstValueFrom(this.api.list(filters));
      this._bookings.set(content);
      this._page.set(meta);
    } catch {
      this._bookings.set([]);
      this._page.set(null);
      this._error.set('No se pudieron cargar las reservas.');
    } finally {
      this._loading.set(false);
    }
  }

  /**
   * UC: Get booking, with its client (GET /users/{id}) and court (GET /courts/{id}) for the detail page.
   * Reloading the selected booking keeps it on screen until the new response arrives.
   */
  async getBooking(id: number): Promise<void> {
    this.detailRequest = id;
    const isLatest = () => this.detailRequest === id;
    if (this._selected()?.id !== id) {
      this._selected.set(null);
      this._selectedClient.set(null);
      this._selectedCourt.set(null);
    }
    this._detailLoading.set(true);
    this._detailError.set(null);
    try {
      const booking = await firstValueFrom(this.api.get(id));
      if (!isLatest()) {
        return;
      }
      this._selected.set(booking);
      const [client, court] = await Promise.all([
        orNull(this.users.get(booking.userId)),
        orNull(this.courts.get(booking.courtId)),
      ]);
      if (isLatest()) {
        this._selectedClient.set(client);
        this._selectedCourt.set(court);
      }
    } catch (error) {
      if (isLatest()) {
        this._selected.set(null);
        this._detailError.set(statusOf(error) === 404 ? 'not-found' : 'failed');
      }
    } finally {
      if (isLatest()) {
        this._detailLoading.set(false);
      }
    }
  }

  /**
   * UC: Create booking (manual, on behalf of `clientId`). Rejects with a {@link BookingError}:
   * 409 = the slot was taken meanwhile, 400 = inactive client or a slot that can no longer be booked.
   */
  async createBooking(request: CreateBookingRequest): Promise<Booking> {
    try {
      const booking = await firstValueFrom(this.api.create(request));
      this._bookings.update((bookings) => [...bookings, booking]);
      return booking;
    } catch (error) {
      throw createErrorOf(error);
    }
  }

  /**
   * UC: Cancel booking (the owner is not bound by the client min-notice rule). Resolves with the cancelled
   * booking of the response, with its `refund`, which replaces it in the list and the detail.
   * Rejects with a {@link BookingError}.
   */
  async cancelBooking(id: number): Promise<Booking> {
    let cancelled: Booking;
    try {
      cancelled = await firstValueFrom(this.api.cancel(id));
    } catch (error) {
      throw cancelErrorOf(error);
    }
    const cancel = (booking: Booking): Booking => (booking.id === id ? cancelled : booking);
    this._bookings.update((bookings) => bookings.map(cancel));
    this._selected.update((booking) => booking && cancel(booking));
    return cancelled;
  }

  /**
   * UC: Reschedule booking (new date and slots on the same court). Rejects with a {@link BookingError};
   * `slotTaken` when a target slot was booked meanwhile.
   */
  async rescheduleBooking(id: number, request: RescheduleBookingRequest): Promise<Booking> {
    let booking: Booking;
    try {
      booking = await firstValueFrom(this.api.reschedule(id, request));
    } catch (error) {
      throw rescheduleErrorOf(error);
    }
    this._bookings.update((bookings) => bookings.map((b) => (b.id === id ? booking : b)));
    this._selected.update((selected) => (selected?.id === id ? booking : selected));
    return booking;
  }

  /**
   * The slots of the booking's court on `date` it can be moved to. Its own current slots count as free,
   * as the server treats them on reschedule. Rejects with a {@link BookingError}.
   */
  async rescheduleSlots(booking: Booking, date: IsoDate): Promise<RescheduleSlot[]> {
    let day;
    try {
      day = await firstValueFrom(this.courts.availability(booking.courtId, date));
    } catch {
      throw new BookingError('No se pudieron cargar los turnos de la pista.');
    }
    const own = new Set(
      date === booking.date ? booking.slots.map((slot) => `${slot.start}-${slot.end}`) : [],
    );
    return day.slots.map(({ start, end, available }) => {
      const current = own.has(`${start}-${end}`);
      return { start, end, available: available || current, current };
    });
  }
}
