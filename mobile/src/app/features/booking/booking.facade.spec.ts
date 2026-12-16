import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { BookingStatus, CreateBookingRequest } from '../../shared/models';
import { bookingFixture, pageOf } from '../../testing/fixtures';
import { ActiveClubStore } from '../../core/club/active-club.store';
import { WalletFacade } from '../wallet/wallet.facade';
import { BookingFacade } from './booking.facade';

describe('BookingFacade', () => {
  const request: CreateBookingRequest = { courtId: 3, date: '2026-06-08', slots: [{ start: '07:00', end: '08:00' }] };
  let facade: BookingFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    facade = TestBed.inject(BookingFacade);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts empty', () => {
    expect(facade.myBookings()).toEqual([]);
    expect(facade.selected()).toBeNull();
    expect(facade.loading()).toBe(false);
  });

  it('createBooking POSTs the chosen court and slots, and adds the booking to myBookings', async () => {
    const pending = facade.createBooking(request);
    expect(facade.loading()).toBe(true);

    const req = http.expectOne(`${environment.apiBaseUrl}/bookings`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(bookingFixture());

    await expect(pending).resolves.toEqual(bookingFixture());
    expect(facade.myBookings()).toEqual([bookingFixture()]);
    expect(facade.loading()).toBe(false);
    expect(facade.error()).toBeNull();
    expect(facade.slotTaken()).toBe(false);
  });

  it('createBooking shows the API message for a rejected request (e.g. a slot outside the schedule)', async () => {
    const pending = facade.createBooking(request);
    http
      .expectOne(`${environment.apiBaseUrl}/bookings`)
      .flush({ status: 400, message: 'Cannot book a slot that has already started' }, { status: 400, statusText: 'Bad Request' });

    await expect(pending).resolves.toBeNull();
    expect(facade.error()).toBe('Ese turno ya no se puede reservar. Vuelve a buscar.');
    expect(facade.slotTaken()).toBe(false);
  });

  it('a new attempt clears the previous conflict', async () => {
    const first = facade.createBooking(request);
    http.expectOne(`${environment.apiBaseUrl}/bookings`).flush(null, { status: 409, statusText: 'Conflict' });
    await first;

    const second = facade.createBooking(request);
    expect(facade.slotTaken()).toBe(false);
    expect(facade.error()).toBeNull();
    http.expectOne(`${environment.apiBaseUrl}/bookings`).flush(bookingFixture());
    await second;
  });

  it('createBooking reports 409 (slot no longer free) as an error', async () => {
    const pending = facade.createBooking(request);
    http
      .expectOne(`${environment.apiBaseUrl}/bookings`)
      .flush({ status: 409, message: 'Slot taken' }, { status: 409, statusText: 'Conflict' });

    await expect(pending).resolves.toBeNull();
    expect(facade.error()).toBe('Ese turno ya no está libre en esa pista. Vuelve a buscar.');
    expect(facade.slotTaken()).toBe(true);
    expect(facade.myBookings()).toEqual([]);
    expect(facade.loading()).toBe(false);
  });

  it('createBooking reports other failures with a generic error', async () => {
    const pending = facade.createBooking(request);
    http
      .expectOne(`${environment.apiBaseUrl}/bookings`)
      .flush(null, { status: 500, statusText: 'Server Error' });

    await expect(pending).resolves.toBeNull();
    expect(facade.error()).toBe('No se pudo crear la reserva.');
    expect(facade.slotTaken()).toBe(false);
  });

  describe('getMyBookings', () => {
    const url = `${environment.apiBaseUrl}/me/bookings`;

    it('loads the client bookings from GET /me/bookings', async () => {
      const bookings = [bookingFixture({ id: 2, date: '2026-06-09' }), bookingFixture({ id: 1 })];
      const pending = facade.getMyBookings({ size: 100 });
      expect(facade.loading()).toBe(true);

      const req = http.expectOne((r) => r.url === url);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('size')).toBe('100');
      req.flush(pageOf(bookings));
      await pending;

      expect(facade.myBookings()).toEqual(bookings);
      expect(facade.loading()).toBe(false);
      expect(facade.error()).toBeNull();
    });

    it('clears the list and shows a Spanish error on failure', async () => {
      const first = facade.getMyBookings();
      http.expectOne((r) => r.url === url).flush(pageOf([bookingFixture()]));
      await first;

      const failing = facade.getMyBookings();
      http.expectOne((r) => r.url === url).flush(null, { status: 500, statusText: 'Server Error' });
      await failing;

      expect(facade.myBookings()).toEqual([]);
      expect(facade.error()).toBe('No se pudieron cargar tus reservas.');
      expect(facade.loading()).toBe(false);
    });
  });

  describe('getBooking', () => {
    const url = `${environment.apiBaseUrl}/bookings/5001`;

    it('sets the selected (own) booking from GET /bookings/{id}', async () => {
      const pending = facade.getBooking(5001);
      const req = http.expectOne(url);
      expect(req.request.method).toBe('GET');
      req.flush(bookingFixture());
      await pending;

      expect(facade.selected()).toEqual(bookingFixture());
      expect(facade.error()).toBeNull();
      expect(facade.loading()).toBe(false);
    });

    it('reports a missing (or someone else\'s) booking in Spanish (404)', async () => {
      const pending = facade.getBooking(5001);
      http.expectOne(url).flush({ status: 404, message: 'x' }, { status: 404, statusText: 'Not Found' });
      await pending;

      expect(facade.selected()).toBeNull();
      expect(facade.error()).toBe('No se encontró la reserva.');
    });

    it('reports other failures with a generic error', async () => {
      const pending = facade.getBooking(5001);
      http.expectOne(url).flush(null, { status: 500, statusText: 'Server Error' });
      await pending;

      expect(facade.error()).toBe('No se pudo cargar la reserva.');
    });
  });

  describe('cancelBooking', () => {
    const url = `${environment.apiBaseUrl}/bookings/5001`;

    async function loaded(): Promise<void> {
      const list = facade.getMyBookings();
      http
        .expectOne((r) => r.url === `${environment.apiBaseUrl}/me/bookings`)
        .flush(pageOf([bookingFixture(), bookingFixture({ id: 5002 })]));
      await list;
      const detail = facade.getBooking(5001);
      http.expectOne(url).flush(bookingFixture());
      await detail;
    }

    const refund = { credits: 1, amount: 14, reference: 're_mock_1', refundedAt: '2026-06-07T08:00:00Z' };

    function answerBalance(balance: number): void {
      http.expectOne(`${environment.apiBaseUrl}/credit/balance`).flush({ balance });
    }

    it('DELETEs the booking and marks it CANCELLED in the list and the detail', async () => {
      await loaded();

      const pending = facade.cancelBooking(5001);
      const req = http.expectOne(url);
      expect(req.request.method).toBe('DELETE');
      req.flush(bookingFixture({ status: BookingStatus.CANCELLED }));

      await expect(pending).resolves.toBe(true);
      answerBalance(3);
      expect(facade.myBookings().map((b) => [b.id, b.status])).toEqual([
        [5001, BookingStatus.CANCELLED],
        [5002, BookingStatus.CONFIRMED],
      ]);
      expect(facade.selected()?.status).toBe(BookingStatus.CANCELLED);
      expect(facade.error()).toBeNull();
    });

    it('keeps the refund of the 200 response in the list and the detail', async () => {
      await loaded();

      const pending = facade.cancelBooking(5001);
      http.expectOne(url).flush(bookingFixture({ status: BookingStatus.CANCELLED, refund }));
      await pending;
      answerBalance(3);

      expect(facade.selected()?.refund).toEqual(refund);
      expect(facade.myBookings().find((b) => b.id === 5001)?.refund).toEqual(refund);
    });

    it('refreshes the credit balance after cancelling, so refunded credits show up', async () => {
      const wallet = TestBed.inject(WalletFacade);
      await loaded();

      const pending = facade.cancelBooking(5001);
      http.expectOne(url).flush(bookingFixture({ status: BookingStatus.CANCELLED, refund }));
      await pending;
      answerBalance(4);
      await vi.waitFor(() => expect(wallet.balance()).toBe(4));
    });

    it('does not refresh the balance when the cancellation fails', async () => {
      await loaded();

      const pending = facade.cancelBooking(5001);
      http.expectOne(url).flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      await pending;

      http.expectNone(`${environment.apiBaseUrl}/credit/balance`);
    });

    it('surfaces the 24-hour min-notice rejection (409) in Spanish and keeps the booking', async () => {
      await loaded();

      const pending = facade.cancelBooking(5001);
      http.expectOne(url).flush(
        { status: 409, message: 'Bookings can only be cancelled or changed at least 24 hours before they start' },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(pending).resolves.toBe(false);
      expect(facade.error()).toBe(
        'Ya no puedes cancelar esta reserva: solo se puede cancelar hasta 24 horas antes de que empiece.',
      );
      expect(facade.myBookings()[0].status).toBe(BookingStatus.CONFIRMED);
      expect(facade.selected()?.status).toBe(BookingStatus.CONFIRMED);
    });

    it('explains a 409 for a booking that is no longer confirmed', async () => {
      const pending = facade.cancelBooking(5001);
      http
        .expectOne(url)
        .flush({ status: 409, message: 'Booking 5001 is CANCELLED' }, { status: 409, statusText: 'Conflict' });

      await expect(pending).resolves.toBe(false);
      expect(facade.error()).toBe('Esta reserva ya no está confirmada.');
    });

    it('reports other failures with a generic error', async () => {
      const pending = facade.cancelBooking(5001);
      http.expectOne(url).flush(null, { status: 500, statusText: 'Server Error' });

      await expect(pending).resolves.toBe(false);
      expect(facade.error()).toBe('No se pudo cancelar la reserva.');
    });
  });

  describe('paying with credit first, then a card (docs/api.md, "Paying a client booking")', () => {
    const fail = (status: number, message: string) =>
      http.expectOne(`${environment.apiBaseUrl}/bookings`).flush({ status, message }, { status, statusText: 'Error' });

    it('sends the chosen card and keeps how the booking was paid', async () => {
      const paid = bookingFixture({
        payment: { creditsUsed: 0, slotsChargedInMoney: 1, amountCharged: 16, paymentMethodId: 7, chargeReference: 'ch_mock_1' },
      });
      const pending = facade.createBooking({ ...request, paymentMethodId: 7 });
      const req = http.expectOne(`${environment.apiBaseUrl}/bookings`);
      expect(req.request.body).toEqual({ ...request, paymentMethodId: 7 });
      req.flush(paid);

      await expect(pending).resolves.toEqual(paid);
    });

    it('a declined card (402) is "Pago rechazado"', async () => {
      const pending = facade.createBooking({ ...request, paymentMethodId: 7 });
      fail(402, 'Payment declined: the booking was not made');

      await expect(pending).resolves.toBeNull();
      expect(facade.error()).toBe('Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');
      expect(facade.slotTaken()).toBe(false);
    });

    it('a missing card for the money remainder (400) asks to choose one', async () => {
      const pending = facade.createBooking(request);
      fail(400, 'paymentMethodId is required to pay the 1 slot not covered by credits');

      await pending;
      expect(facade.error()).toBe('No tienes créditos suficientes: elige una tarjeta para pagar el importe.');
    });

    it('a card that is no longer usable (404) says so', async () => {
      const pending = facade.createBooking({ ...request, paymentMethodId: 9 });
      fail(404, 'Payment method 9 not found');

      await pending;
      expect(facade.error()).toBe('Esa tarjeta ya no está disponible. Elige otra.');
    });

    it('a court that is gone (404) keeps its message', async () => {
      const pending = facade.createBooking(request);
      fail(404, 'Court 3 not found');

      await pending;
      expect(facade.error()).toBe('Esa pista ya no está disponible. Vuelve a buscar.');
    });

    it.each([
      [402, 'Payment declined: the booking was not made', 'declined'],
      [400, 'paymentMethodId is required to pay the 1 slot not covered by credits', 'rejected'],
      [404, 'Payment method 9 not found', 'rejected'],
      [409, '07:00-08:00 is not available on court 3', 'rejected'],
      [500, 'boom', 'failed'],
    ] as const)('tells what kind of failure a %s was, for the payment progress', async (status, message, kind) => {
      const pending = facade.createBooking({ ...request, paymentMethodId: 7 });
      fail(status, message);
      await pending;

      expect(facade.failureKind()).toBe(kind);
    });

    it('a new attempt, and a booking made, have no failure kind', async () => {
      const failing = facade.createBooking(request);
      fail(402, 'Payment declined');
      await failing;

      const pending = facade.createBooking(request);
      expect(facade.failureKind()).toBeNull();
      http.expectOne(`${environment.apiBaseUrl}/bookings`).flush(bookingFixture());
      await pending;
      expect(facade.failureKind()).toBeNull();
    });
  });

  describe('bookMany: several courts in one checkout', () => {
    const url = `${environment.apiBaseUrl}/bookings`;
    const slots = [{ start: '07:00', end: '08:00' }];
    const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    const paid = (courtId: number, creditsUsed: number, amountCharged: number) =>
      bookingFixture({
        id: 5000 + courtId,
        courtId,
        courtName: `Court ${courtId}`,
        payment: {
          creditsUsed,
          slotsChargedInMoney: creditsUsed ? 0 : 1,
          amountCharged,
          paymentMethodId: amountCharged ? 7 : null,
          chargeReference: amountCharged ? 'ch_mock' : null,
        },
      });
    /** The only pending POST /bookings, once the previous one has been answered. */
    async function next() {
      await settle();
      const pending = http.match(url);
      expect(pending).toHaveLength(1);
      return pending[0];
    }

    it('sends one POST per court, one after the other in the given order, and sums the payments', async () => {
      const pending = facade.bookMany({ courtIds: [1, 3], date: '2026-06-08', slots });
      expect(facade.loading()).toBe(true);

      const first = await next();
      expect(first.request.body).toEqual({ courtId: 1, date: '2026-06-08', slots });
      first.flush(paid(1, 1, 0));
      const second = await next();
      expect(second.request.body).toEqual({ courtId: 3, date: '2026-06-08', slots });
      second.flush(paid(3, 1, 0));

      const outcome = await pending;
      expect(outcome.results).toEqual([
        { courtId: 1, booking: paid(1, 1, 0), reason: null },
        { courtId: 3, booking: paid(3, 1, 0), reason: null },
      ]);
      expect(outcome.booked).toEqual([paid(1, 1, 0), paid(3, 1, 0)]);
      expect(outcome.creditsUsed).toBe(2);
      expect(outcome.amountCharged).toBe(0);
      expect(outcome.error).toBeNull();
      expect(facade.myBookings().map((b) => b.id)).toEqual([5003, 5001]);
      expect(facade.loading()).toBe(false);
    });

    it('sends the chosen card with every booking and sums what was charged', async () => {
      const pending = facade.bookMany({ courtIds: [1, 3], date: '2026-06-08', slots, paymentMethodId: 7 });

      const first = await next();
      expect(first.request.body).toEqual({ courtId: 1, date: '2026-06-08', slots, paymentMethodId: 7 });
      first.flush(paid(1, 1, 0));
      const second = await next();
      expect(second.request.body).toEqual(expect.objectContaining({ courtId: 3, paymentMethodId: 7 }));
      second.flush(paid(3, 0, 14));

      const outcome = await pending;
      expect(outcome.creditsUsed).toBe(1);
      expect(outcome.amountCharged).toBe(14);
      expect(outcome.failureKind).toBeNull();
      expect(outcome.slotTaken).toBe(false);
    });

    it('stops at the first failure and keeps the bookings already made', async () => {
      const pending = facade.bookMany({ courtIds: [1, 2, 3], date: '2026-06-08', slots });
      (await next()).flush(paid(1, 1, 0));
      (await next()).flush({ status: 409, message: '07:00-08:00 is not available on court 2' }, { status: 409, statusText: 'Conflict' });
      await settle();
      expect(http.match(url)).toHaveLength(0);

      const outcome = await pending;
      expect(outcome.results).toEqual([
        { courtId: 1, booking: paid(1, 1, 0), reason: null },
        { courtId: 2, booking: null, reason: 'Pista ocupada' },
        { courtId: 3, booking: null, reason: 'No se ha intentado' },
      ]);
      expect(outcome.booked).toEqual([paid(1, 1, 0)]);
      expect(outcome.error).toBe('Ese turno ya no está libre en esa pista. Vuelve a buscar.');
      expect(facade.myBookings().map((b) => b.id)).toEqual([5001]);
      expect(facade.loading()).toBe(false);
    });

    it.each([
      [402, 'Payment declined: the booking was not made', 'Pago rechazado'],
      [404, 'Payment method 7 not found', 'Tarjeta no disponible'],
      [404, 'Court 2 not found', 'Pista no disponible'],
      [400, 'paymentMethodId is required to pay the 1 slots not covered by credits', 'Falta una tarjeta'],
      [400, 'Cannot book a slot that has already started', 'Turno no disponible'],
      [500, '', 'No se pudo reservar'],
    ])('a %s (%s) is shown as "%s"', async (status, message, reason) => {
      const pending = facade.bookMany({ courtIds: [1, 2], date: '2026-06-08', slots });
      (await next()).flush(paid(1, 1, 0));
      (await next()).flush({ status, message }, { status, statusText: 'Error' });

      expect((await pending).results[1].reason).toBe(reason);
    });

    it('a first failure books nothing and tells its kind, like createBooking', async () => {
      const pending = facade.bookMany({ courtIds: [1, 3], date: '2026-06-08', slots, paymentMethodId: 7 });
      (await next()).flush({ status: 402, message: 'Payment declined' }, { status: 402, statusText: 'Payment Required' });

      const outcome = await pending;
      expect(outcome.booked).toEqual([]);
      expect(outcome.failureKind).toBe('declined');
      expect(outcome.slotTaken).toBe(false);
      expect(outcome.error).toBe('Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');
      expect(facade.failureKind()).toBe('declined');
      expect(http.match(url)).toHaveLength(0);
    });

    it('a slot taken on the first court is told apart', async () => {
      const pending = facade.bookMany({ courtIds: [3], date: '2026-06-08', slots });
      (await next()).flush({ status: 409, message: 'taken' }, { status: 409, statusText: 'Conflict' });

      const outcome = await pending;
      expect(outcome.slotTaken).toBe(true);
      expect(outcome.failureKind).toBe('rejected');
    });

    it('a declined card after some bookings keeps them, with "Pago rechazado" for the rest', async () => {
      const pending = facade.bookMany({ courtIds: [1, 3], date: '2026-06-08', slots, paymentMethodId: 7 });
      (await next()).flush(paid(1, 0, 14));
      (await next()).flush({ status: 402, message: 'Payment declined' }, { status: 402, statusText: 'Payment Required' });

      const outcome = await pending;
      expect(outcome.booked).toEqual([paid(1, 0, 14)]);
      expect(outcome.amountCharged).toBe(14);
      expect(outcome.results[1].reason).toBe('Pago rechazado');
      expect(outcome.failureKind).toBe('declined');
    });
  });

  it('forgets the bookings of the previous club when the active club changes', async () => {
    const done = facade.getMyBookings();
    http.expectOne((r) => r.url === `${environment.apiBaseUrl}/me/bookings`).flush(pageOf([bookingFixture()]));
    await done;
    const one = facade.getBooking(5001);
    http.expectOne(`${environment.apiBaseUrl}/bookings/5001`).flush(bookingFixture());
    await one;

    const store = TestBed.inject(ActiveClubStore);
    store.select((store.activeClubId() ?? 0) + 1);
    TestBed.tick();
    localStorage.clear();

    expect(facade.myBookings()).toEqual([]);
    expect(facade.selected()).toBeNull();
    expect(facade.error()).toBeNull();
    expect(facade.slotTaken()).toBe(false);
    expect(facade.failureKind()).toBeNull();
  });
});
