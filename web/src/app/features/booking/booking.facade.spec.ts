import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ActiveClubStore } from '../../core/club/active-club.store';

import { Booking, BookingStatus } from '../../shared/models';
import { bookingFixture, clientFixture, courtFixture } from '../../testing/fixtures';
import { API, pageOf, setUpHttp } from '../../testing/http';
import { BookingError, BookingFacade } from './booking.facade';

describe('BookingFacade', () => {
  const other: Booking = {
    ...bookingFixture,
    id: 5002,
    slots: [{ start: '09:00', end: '10:00', price: 16 }],
  };
  const url = `${API}/bookings`;

  let facade: BookingFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    http = setUpHttp();
    facade = TestBed.inject(BookingFacade);
  });

  afterEach(() => http.verify());

  /** Makes another club the active one and runs the effects. */
  function switchClub(): void {
    const store = TestBed.inject(ActiveClubStore);
    store.select((store.activeClubId() ?? 0) + 1);
    TestBed.tick();
    localStorage.clear();
  }

  async function errorOf(promise: Promise<unknown>): Promise<BookingError> {
    try {
      await promise;
    } catch (error) {
      return error as BookingError;
    }
    throw new Error('expected the promise to reject');
  }

  async function loaded(bookings: Booking[]): Promise<void> {
    const loading = facade.listBookings({ date: '2026-06-08', courtId: 3 });
    http.expectOne((r) => r.url === url).flush(pageOf(bookings));
    await loading;
  }

  it('starts with empty state', () => {
    expect(facade.bookings()).toEqual([]);
    expect(facade.selected()).toBeNull();
    expect(facade.filters()).toEqual({});
    expect(facade.page()).toBeNull();
    expect(facade.loading()).toBe(false);
    expect(facade.error()).toBeNull();
  });

  describe('listBookings', () => {
    it('loads one page of bookings for the given filters and keeps the page metadata', async () => {
      const filters = { date: '2026-06-08', courtId: 3, size: 100 };
      const loading = facade.listBookings(filters);
      expect(facade.loading()).toBe(true);
      expect(facade.filters()).toEqual(filters);

      const req = http.expectOne((r) => r.url === url);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('date')).toBe('2026-06-08');
      expect(req.request.params.get('courtId')).toBe('3');
      expect(req.request.params.get('size')).toBe('100');
      req.flush(pageOf([bookingFixture, other], 0, 100));
      await loading;

      expect(facade.bookings()).toEqual([bookingFixture, other]);
      expect(facade.page()).toEqual({ page: 0, size: 100, totalElements: 2, totalPages: 1 });
      expect(facade.loading()).toBe(false);
      expect(facade.error()).toBeNull();
    });

    it('clears the list and sets a Spanish error on failure', async () => {
      await loaded([bookingFixture]);

      const failing = facade.listBookings({});
      http.expectOne((r) => r.url === url).flush(null, { status: 500, statusText: 'Error' });
      await failing;

      expect(facade.bookings()).toEqual([]);
      expect(facade.page()).toBeNull();
      expect(facade.error()).toBe('No se pudieron cargar las reservas.');
      expect(facade.loading()).toBe(false);
    });
  });

  describe('cancelBooking', () => {
    it('(DELETE, 200) resolves with the cancelled booking and its refund, and keeps it everywhere', async () => {
      await loaded([bookingFixture, other]);
      const refund = {
        credits: 1,
        amount: 14,
        reference: 're_mock_1',
        refundedAt: '2026-06-07T08:00:00Z',
      };

      const cancelling = facade.cancelBooking(5001);
      const req = http.expectOne(`${url}/5001`);
      expect(req.request.method).toBe('DELETE');
      req.flush({ ...bookingFixture, status: BookingStatus.CANCELLED, refund });

      expect((await cancelling).refund).toEqual(refund);
      expect(facade.bookings()[0].refund).toEqual(refund);

      expect(facade.bookings().map((b) => [b.id, b.status])).toEqual([
        [5001, BookingStatus.CANCELLED],
        [5002, BookingStatus.CONFIRMED],
      ]);
    });

    it('rejects a 409 (not CONFIRMED any more) with a Spanish message', async () => {
      const cancelling = facade.cancelBooking(5001);
      http
        .expectOne(`${url}/5001`)
        .flush(
          { status: 409, message: 'Booking 5001 is CANCELLED' },
          { status: 409, statusText: 'Conflict' },
        );

      const error = await errorOf(cancelling);
      expect(error).toBeInstanceOf(BookingError);
      expect(error.message).toBe('La reserva ya no está confirmada; no se puede cancelar.');
    });

    it('rejects a 404 with a Spanish message', async () => {
      const cancelling = facade.cancelBooking(5001);
      http
        .expectOne(`${url}/5001`)
        .flush({ status: 404, message: 'x' }, { status: 404, statusText: 'Not Found' });

      expect((await errorOf(cancelling)).message).toBe('La reserva ya no existe.');
    });

    it('rejects a 400 with a Spanish message', async () => {
      const cancelling = facade.cancelBooking(5001);
      http
        .expectOne(`${url}/5001`)
        .flush({ status: 400, message: 'x' }, { status: 400, statusText: 'Bad Request' });

      expect((await errorOf(cancelling)).message).toBe('La reserva no se puede cancelar.');
    });

    it('rejects any other failure with a generic message and leaves the list untouched', async () => {
      await loaded([bookingFixture]);

      const cancelling = facade.cancelBooking(5001);
      http.expectOne(`${url}/5001`).flush(null, { status: 500, statusText: 'Error' });

      expect((await errorOf(cancelling)).message).toBe('No se pudo cancelar la reserva.');
      expect(facade.bookings()[0].status).toBe(BookingStatus.CONFIRMED);
    });
  });

  describe('getBooking', () => {
    const bookingUrl = `${url}/5001`;
    /** Lets the awaited booking resolve so the follow-up requests are sent. */
    const settle = () => new Promise((resolve) => setTimeout(resolve));

    async function loadedDetail(): Promise<void> {
      const loading = facade.getBooking(5001);
      http.expectOne(bookingUrl).flush(bookingFixture);
      await settle();
      http.expectOne(`${API}/users/42`).flush(clientFixture);
      http.expectOne(`${API}/courts/3`).flush(courtFixture);
      await loading;
    }

    it('GETs /bookings/{id}, then its client and court, and selects all three', async () => {
      const loading = facade.getBooking(5001);
      expect(facade.detailLoading()).toBe(true);
      const req = http.expectOne(bookingUrl);
      expect(req.request.method).toBe('GET');
      req.flush(bookingFixture);
      await settle();

      expect(facade.selected()).toEqual(bookingFixture);
      http.expectOne(`${API}/users/42`).flush(clientFixture);
      http.expectOne(`${API}/courts/3`).flush(courtFixture);
      await loading;

      expect(facade.selectedClient()).toEqual(clientFixture);
      expect(facade.selectedCourt()).toEqual(courtFixture);
      expect(facade.detailLoading()).toBe(false);
      expect(facade.detailError()).toBeNull();
    });

    it('keeps the booking when its client or court cannot be read', async () => {
      const loading = facade.getBooking(5001);
      http.expectOne(bookingUrl).flush(bookingFixture);
      await settle();
      http.expectOne(`${API}/users/42`).flush(null, { status: 404, statusText: 'Not Found' });
      http.expectOne(`${API}/courts/3`).flush(null, { status: 500, statusText: 'Error' });
      await loading;

      expect(facade.selected()).toEqual(bookingFixture);
      expect(facade.selectedClient()).toBeNull();
      expect(facade.selectedCourt()).toBeNull();
      expect(facade.detailError()).toBeNull();
    });

    it('flags a missing booking (404) as not found', async () => {
      const loading = facade.getBooking(5001);
      http.expectOne(bookingUrl).flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      await loading;

      expect(facade.selected()).toBeNull();
      expect(facade.detailError()).toBe('not-found');
      expect(facade.detailLoading()).toBe(false);
    });

    it('flags any other failure as failed', async () => {
      const loading = facade.getBooking(5001);
      http.expectOne(bookingUrl).flush(null, { status: 500, statusText: 'Error' });
      await loading;

      expect(facade.detailError()).toBe('failed');
    });

    it('clears another booking at once but keeps the same one while it reloads', async () => {
      await loadedDetail();

      const reloading = facade.getBooking(5001);
      expect(facade.selected()).toEqual(bookingFixture);
      http.expectOne(bookingUrl).flush({ ...bookingFixture, status: BookingStatus.CANCELLED });
      await settle();
      http.expectOne(`${API}/users/42`).flush(clientFixture);
      http.expectOne(`${API}/courts/3`).flush(courtFixture);
      await reloading;
      expect(facade.selected()?.status).toBe(BookingStatus.CANCELLED);

      const switching = facade.getBooking(5002);
      expect(facade.selected()).toBeNull();
      expect(facade.selectedClient()).toBeNull();
      expect(facade.selectedCourt()).toBeNull();
      http.expectOne(`${url}/5002`).flush(null, { status: 404, statusText: 'Not Found' });
      await switching;
    });

    it('ignores the response of a booking that is no longer the latest requested', async () => {
      const first = facade.getBooking(5001);
      const second = facade.getBooking(5002);
      http.expectOne(`${url}/5002`).flush(other);
      http.expectOne(bookingUrl).flush(bookingFixture);
      await settle();
      http.match(() => true).forEach((req) => req.flush(null, { status: 500, statusText: 'x' }));
      await Promise.all([first, second]);

      expect(facade.selected()).toEqual(other);
    });

    it('a cancel marks the selected booking CANCELLED', async () => {
      await loadedDetail();

      const cancelling = facade.cancelBooking(5001);
      http.expectOne(bookingUrl).flush({ ...bookingFixture, status: BookingStatus.CANCELLED });
      await cancelling;

      expect(facade.selected()?.status).toBe(BookingStatus.CANCELLED);
    });
  });
  describe('createBooking', () => {
    const request = {
      courtId: 3,
      date: '2026-06-08',
      slots: [{ start: '07:00', end: '08:00' }],
      clientId: 42,
    };

    async function failingWith(status: number, message: string): Promise<BookingError> {
      const creating = facade.createBooking(request);
      http.expectOne(url).flush({ status, message }, { status, statusText: 'Error' });
      return errorOf(creating);
    }

    it('POSTs the manual booking for the client, appends it and resolves with it', async () => {
      await loaded([other]);

      const creating = facade.createBooking(request);
      const req = http.expectOne(url);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(request);
      req.flush(bookingFixture);

      expect(await creating).toEqual(bookingFixture);
      expect(facade.bookings()).toEqual([other, bookingFixture]);
    });

    it('explains a slot taken meanwhile (409)', async () => {
      const error = await failingWith(409, '07:00-08:00 is not available on court 3');

      expect(error).toBeInstanceOf(BookingError);
      expect(error.message).toBe('Ese turno acaba de ocuparse en esta pista. Elige otro.');
      expect(error.slotTaken).toBe(true);
    });

    it('explains an inactive client (400)', async () => {
      const error = await failingWith(400, 'Client 42 is inactive');
      expect(error.message).toBe(
        'El cliente está dado de baja. Reactívalo en Clientes antes de reservar.',
      );
      expect(error.slotTaken).toBe(false);
    });

    it('explains any other rejected slot (400)', async () => {
      expect((await failingWith(400, 'Cannot book a slot that has already started')).message).toBe(
        'Ese turno ya no se puede reservar (ya ha empezado o está fuera del horario).',
      );
    });

    it('explains a missing court or client (404) and any other failure', async () => {
      expect((await failingWith(404, 'Client 42 not found')).message).toBe(
        'La pista o el cliente ya no existen.',
      );
      expect((await failingWith(500, 'boom')).message).toBe('No se pudo crear la reserva.');
    });
  });
  describe('rescheduleBooking', () => {
    const request = { date: '2026-06-09', slots: [{ start: '18:00', end: '19:00' }] };
    const moved: Booking = {
      ...bookingFixture,
      date: '2026-06-09',
      slots: [{ start: '18:00', end: '19:00', price: 20 }],
      totalPrice: 20,
    };

    async function failingWith(status: number, message: string): Promise<BookingError> {
      const rescheduling = facade.rescheduleBooking(5001, request);
      http.expectOne(`${url}/5001`).flush({ status, message }, { status, statusText: 'Error' });
      return errorOf(rescheduling);
    }

    it('explains in Spanish that rescheduling a paid booking cannot change its price (400)', async () => {
      const error = await failingWith(
        400,
        'The new slots cost 33.00 but the booking paid 16.50: rescheduling cannot charge or refund money',
      );

      expect(error.message).toBe(
        'Los turnos nuevos cuestan 33,00\u00a0€ y la reserva pagó 16,50\u00a0€: al reprogramar no se cobra ni se devuelve dinero. Elige turnos del mismo importe.',
      );
      expect(error.slotTaken).toBe(false);
    });

    it('PATCHes the new date and slots, replaces the booking everywhere and resolves with it', async () => {
      await loaded([bookingFixture, other]);

      const rescheduling = facade.rescheduleBooking(5001, request);
      const req = http.expectOne(`${url}/5001`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual(request);
      req.flush(moved);

      expect(await rescheduling).toEqual(moved);
      expect(facade.bookings()).toEqual([moved, other]);
    });

    it('replaces the selected booking', async () => {
      const loading = facade.getBooking(5001);
      http.expectOne(`${url}/5001`).flush(bookingFixture);
      await new Promise((resolve) => setTimeout(resolve));
      http.match(() => true).forEach((r) => r.flush(null, { status: 500, statusText: 'x' }));
      await loading;

      const rescheduling = facade.rescheduleBooking(5001, request);
      http.expectOne(`${url}/5001`).flush(moved);
      await rescheduling;

      expect(facade.selected()).toEqual(moved);
    });

    it('explains a target slot taken meanwhile (409)', async () => {
      const error = await failingWith(409, '18:00-19:00 is not available on court 3');
      expect(error.message).toBe('Ese turno acaba de ocuparse en esta pista. Elige otro.');
      expect(error.slotTaken).toBe(true);
    });

    it('explains a booking that is no longer CONFIRMED (409)', async () => {
      const error = await failingWith(409, 'Booking 5001 is CANCELLED');
      expect(error.message).toBe('La reserva ya no está confirmada; no se puede reprogramar.');
      expect(error.slotTaken).toBe(false);
    });

    it('explains rejected slots (400), a missing booking (404) and any other failure', async () => {
      expect((await failingWith(400, 'Slots must be consecutive')).message).toBe(
        'Esos turnos no se pueden reservar (ya han empezado, están fuera del horario o no son consecutivos).',
      );
      expect((await failingWith(404, 'x')).message).toBe('La reserva ya no existe.');
      expect((await failingWith(500, 'x')).message).toBe('No se pudo reprogramar la reserva.');
    });
  });

  describe('rescheduleSlots', () => {
    const dayUrl = `${API}/courts/3/availability`;
    const twoSlots = {
      ...bookingFixture,
      slots: [
        { start: '07:00', end: '08:00', price: 16 },
        { start: '08:00', end: '09:00', price: 16 },
      ],
    };

    it("GETs the court's day and lists its slots, the booking's own ones as free", async () => {
      const loading = facade.rescheduleSlots(twoSlots, '2026-06-08');
      const req = http.expectOne((r) => r.url === dayUrl);
      expect(req.request.params.get('date')).toBe('2026-06-08');
      req.flush({
        courtId: 3,
        courtName: 'Court 3',
        date: '2026-06-08',
        slots: [
          { start: '07:00', end: '08:00', available: false },
          { start: '08:00', end: '09:00', available: false },
          { start: '09:00', end: '10:00', available: true },
          { start: '10:00', end: '11:00', available: false },
        ],
      });

      expect(await loading).toEqual([
        { start: '07:00', end: '08:00', available: true, current: true },
        { start: '08:00', end: '09:00', available: true, current: true },
        { start: '09:00', end: '10:00', available: true, current: false },
        { start: '10:00', end: '11:00', available: false, current: false },
      ]);
    });

    it('does not free the same times on another day', async () => {
      const loading = facade.rescheduleSlots(twoSlots, '2026-06-09');
      http
        .expectOne((r) => r.url === dayUrl)
        .flush({
          courtId: 3,
          courtName: 'Court 3',
          date: '2026-06-09',
          slots: [{ start: '07:00', end: '08:00', available: false }],
        });

      expect(await loading).toEqual([
        { start: '07:00', end: '08:00', available: false, current: false },
      ]);
    });

    it('rejects with a Spanish message when the day cannot be read', async () => {
      const loading = facade.rescheduleSlots(twoSlots, '2026-06-09');
      http.expectOne((r) => r.url === dayUrl).flush(null, { status: 500, statusText: 'Error' });

      expect((await errorOf(loading)).message).toBe(
        'No se pudieron cargar los turnos de la pista.',
      );
    });
  });

  it('forgets the selected booking, client and court of the previous club when the active club changes', async () => {
    const loading = facade.getBooking(5001);
    http.expectOne(`${url}/5001`).flush(bookingFixture);
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne(`${API}/users/42`).flush(clientFixture);
    http.expectOne(`${API}/courts/3`).flush(courtFixture);
    await loading;
    expect(facade.selectedCourt()).toEqual(courtFixture);

    switchClub();

    expect(facade.selected()).toBeNull();
    expect(facade.selectedClient()).toBeNull();
    expect(facade.selectedCourt()).toBeNull();
  });
});
