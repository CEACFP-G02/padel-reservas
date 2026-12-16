import { TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';

import { PaymentMethod } from '../../../shared/models';
import { bookingFixture } from '../../../testing/fixtures';
import { BookingGroupOutcome } from '../booking.facade';
import { BookingProgressModalComponent } from './booking-progress.modal';
import {
  BookingProgressRequest,
  BookingProgressService,
  BookingProgressSession,
  MIN_BOOKING_MS,
  MIN_CHARGING_MS,
  MIN_REDUCED_MS,
} from './booking-progress.service';

describe('BookingProgressService', () => {
  const visa: PaymentMethod = { id: 7, brand: 'VISA', last4: '4242', expiry: '2028-12', default: true };
  const master: PaymentMethod = { id: 8, brand: 'MASTERCARD', last4: '4444', expiry: '2029-01', default: false };
  const slots = [{ start: '18:00', end: '19:00' }];
  const one = [{ id: 1, name: 'PC-01', slots, price: 14 }];
  const two = [...one, { id: 3, name: 'PE-03', slots, price: 14 }];

  let create: ReturnType<typeof vi.fn>;
  let modal: { present: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn>; onDidDismiss: () => Promise<unknown> };
  let externalDismiss: () => void;
  let reducedMotion: boolean;

  const outcome = (courts: number, booked: number, overrides: Partial<BookingGroupOutcome> = {}): BookingGroupOutcome => {
    const results = Array.from({ length: courts }, (_, i) => ({
      courtId: i + 1,
      booking: i < booked ? bookingFixture({ id: 5000 + i, courtId: i + 1 }) : null,
      reason: i < booked ? null : 'Pista ocupada',
    }));
    return {
      results,
      booked: results.flatMap((r) => (r.booking ? [r.booking] : [])),
      creditsUsed: booked,
      amountCharged: 0,
      error: booked === courts ? null : 'Ese turno ya no está libre en esa pista. Vuelve a buscar.',
      failureKind: booked === courts ? null : 'rejected',
      slotTaken: booked !== courts,
      ...overrides,
    };
  };

  /** An action that resolves after `ms` with `value` (or rejects when `value` is an Error). */
  const after = (ms: number, value: BookingGroupOutcome | Error) =>
    vi.fn(
      () =>
        new Promise<BookingGroupOutcome>((resolve, reject) =>
          setTimeout(() => (value instanceof Error ? reject(value) : resolve(value)), ms),
        ),
    );

  beforeEach(() => {
    vi.useFakeTimers();
    reducedMotion = false;
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: reducedMotion && query.includes('reduce') }));
    modal = {
      present: vi.fn().mockResolvedValue(undefined),
      dismiss: vi.fn().mockResolvedValue(true),
      onDidDismiss: () => new Promise((resolve) => (externalDismiss = () => resolve({}))),
    };
    create = vi.fn().mockResolvedValue(modal);
    TestBed.configureTestingModule({ providers: [{ provide: ModalController, useValue: { create } }] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function start(request: Partial<BookingProgressRequest> & Pick<BookingProgressRequest, 'action'>) {
    const service = TestBed.inject(BookingProgressService);
    const result = service.run({
      date: '2026-11-14',
      courts: one,
      payment: { credits: 1, cardAmount: 0, method: null },
      methods: [visa, master],
      ...request,
    });
    await vi.advanceTimersByTimeAsync(0);
    const options = create.mock.calls[0][0];
    return { result, options, session: options.componentProps.session as BookingProgressSession };
  }

  /** Advances the fake clock and reports the phase. */
  async function at(session: BookingProgressSession, ms: number) {
    await vi.advanceTimersByTimeAsync(ms);
    return session.phase();
  }

  it('opens the modal on the confirm phase, which the backdrop may dismiss', async () => {
    const { options, session } = await start({ action: after(100, outcome(1, 1)) });

    expect(options.component).toBe(BookingProgressModalComponent);
    expect(options.backdropDismiss).toBe(true);
    expect(modal.present).toHaveBeenCalled();
    expect(session.phase()).toBe('confirm');
    expect(await options.canDismiss()).toBe(true);
  });

  it('dismissing the confirm phase (backdrop, back) cancels without booking', async () => {
    const action = after(100, outcome(1, 1));
    const { result } = await start({ action });

    externalDismiss();

    await expect(result).resolves.toEqual({ status: 'cancelled', outcome: null, next: null });
    expect(action).not.toHaveBeenCalled();
  });

  it('Cancelar cancels and closes the modal', async () => {
    const { result, session } = await start({ action: after(100, outcome(1, 1)) });

    session.cancel();

    await expect(result).resolves.toEqual({ status: 'cancelled', outcome: null, next: null });
    expect(modal.dismiss).toHaveBeenCalled();
  });

  it('credits only, one court: confirm → booking (at least 1500 ms, no card sent) → success', async () => {
    const action = after(100, outcome(1, 1));
    const { session } = await start({ action });

    session.confirm();
    expect(session.phase()).toBe('booking');
    expect(action).toHaveBeenCalledWith(null);
    expect(await at(session, MIN_BOOKING_MS - 1)).toBe('booking');
    expect(await at(session, 1)).toBe('success');
  });

  it('credits only, several courts: the same sequence, never charging', async () => {
    const { session } = await start({ courts: two, payment: { credits: 2, cardAmount: 0, method: null }, action: after(100, outcome(2, 2)) });
    const phases: string[] = [];

    session.confirm();
    for (let t = 0; t < 2000; t += 100) {
      phases.push(await at(session, 100));
    }

    expect([...new Set(['booking', ...phases])]).toEqual(['booking', 'success']);
  });

  it.each([
    ['mixed', { credits: 1, cardAmount: 14, method: visa }],
    ['card only', { credits: 0, cardAmount: 28, method: visa }],
  ])('%s: confirm → booking → charging (with the card) → success, at least 2200 ms in all', async (_, payment) => {
    const action = after(100, outcome(2, 2));
    const { session } = await start({ courts: two, payment, action });

    session.confirm();
    expect(session.phase()).toBe('booking');
    expect(action).toHaveBeenCalledWith(7);
    expect(await at(session, 599)).toBe('booking');
    expect(await at(session, 1)).toBe('charging');
    expect(await at(session, MIN_CHARGING_MS - 600 - 1)).toBe('charging');
    expect(await at(session, 1)).toBe('success');
  });

  it('the minimums are not additive: a slow sequence with money due ends when it answers', async () => {
    const { session } = await start({ payment: { credits: 0, cardAmount: 14, method: visa }, action: after(3000, outcome(1, 1)) });

    session.confirm();
    expect(await at(session, 2999)).toBe('charging');
    expect(await at(session, 1)).toBe('success');
    expect(MIN_CHARGING_MS).toBeGreaterThan(MIN_BOOKING_MS);
  });

  it('a slow credits-only sequence keeps booking until it answers', async () => {
    const { session } = await start({ action: after(2500, outcome(1, 1)) });

    session.confirm();
    expect(await at(session, 2499)).toBe('booking');
    expect(await at(session, 1)).toBe('success');
  });

  it('with reduced motion every minimum is 600 ms', async () => {
    reducedMotion = true;
    const { session } = await start({ payment: { credits: 0, cardAmount: 14, method: visa }, action: after(50, outcome(1, 1)) });

    session.confirm();
    expect(await at(session, MIN_REDUCED_MS - 1)).not.toBe('success');
    expect(await at(session, 1)).toBe('success');
  });

  it('cannot be dismissed from outside while booking or charging, nor on an outcome', async () => {
    const { options, session } = await start({ action: after(100, outcome(1, 1)) });

    session.confirm();
    expect(await options.canDismiss()).toBe(false);
    await at(session, MIN_BOOKING_MS);
    expect(session.phase()).toBe('success');
    expect(await options.canDismiss()).toBe(false);
  });

  it('Aceptar on success resolves booked and asks for Mis reservas', async () => {
    const done = outcome(1, 1);
    const { result, session } = await start({ action: after(100, done) });
    session.confirm();
    await at(session, MIN_BOOKING_MS);

    session.accept();

    await expect(result).resolves.toEqual({ status: 'booked', outcome: done, next: 'bookings' });
    expect(modal.dismiss).toHaveBeenCalled();
  });

  it('some courts booked: partial; "Ver mis reservas" or "Cerrar"', async () => {
    const partial = outcome(3, 1);
    const { result, session } = await start({ courts: two, action: after(100, partial) });
    session.confirm();
    expect(await at(session, MIN_BOOKING_MS)).toBe('partial');
    expect(session.outcome()).toEqual(partial);

    session.myBookings();
    await expect(result).resolves.toEqual({ status: 'partial', outcome: partial, next: 'bookings' });
  });

  it('closing a partial result stays on the search', async () => {
    const partial = outcome(2, 1);
    const { result, session } = await start({ courts: two, action: after(100, partial) });
    session.confirm();
    await at(session, MIN_BOOKING_MS);

    session.close();
    await expect(result).resolves.toEqual({ status: 'partial', outcome: partial, next: null });
  });

  it('declined with nothing booked: "Cambiar tarjeta" goes back to confirm with the card list, then books with the new card', async () => {
    const declined = outcome(1, 0, {
      failureKind: 'declined',
      slotTaken: false,
      error: 'Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.',
    });
    const action = vi.fn().mockResolvedValueOnce(declined).mockResolvedValueOnce(outcome(1, 1));
    const { session } = await start({ payment: { credits: 0, cardAmount: 14, method: visa }, action });

    session.confirm();
    expect(await at(session, MIN_CHARGING_MS)).toBe('declined');
    expect(session.message()).toBe('Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');

    session.changeCard();
    expect(session.phase()).toBe('confirm');
    expect(session.pickCard()).toBe(true);

    session.selectCard(8);
    session.confirm();
    expect(action).toHaveBeenLastCalledWith(8);
    expect(await at(session, MIN_CHARGING_MS)).toBe('success');
  });

  it('closing a declined payment resolves failed', async () => {
    const declined = outcome(1, 0, { failureKind: 'declined', slotTaken: false });
    const { result, session } = await start({ payment: { credits: 0, cardAmount: 14, method: visa }, action: after(0, declined) });
    session.confirm();
    await at(session, MIN_CHARGING_MS);

    session.close();
    await expect(result).resolves.toEqual({ status: 'failed', outcome: declined, next: null });
  });

  it('another failure: error; "Reintentar" runs again from booking', async () => {
    const failed = outcome(1, 0, { failureKind: 'failed', slotTaken: false, error: 'No se pudo crear la reserva.' });
    const action = vi.fn().mockResolvedValueOnce(failed).mockResolvedValueOnce(outcome(1, 1));
    const { session } = await start({ action });

    session.confirm();
    expect(await at(session, MIN_BOOKING_MS)).toBe('error');
    expect(session.message()).toBe('No se pudo crear la reserva.');

    session.retry();
    expect(session.phase()).toBe('booking');
    expect(action).toHaveBeenCalledTimes(2);
    expect(await at(session, MIN_BOOKING_MS)).toBe('success');
  });

  it('an action that throws is an error with a generic message', async () => {
    const { session } = await start({ action: after(0, new Error('boom')) });

    session.confirm();
    expect(await at(session, MIN_BOOKING_MS)).toBe('error');
    expect(session.message()).toBe('No se pudo completar la reserva.');
  });

  it('a slot taken on the only court: rejected as "Pista ocupada"; "Volver a buscar" asks for a new search', async () => {
    const taken = outcome(1, 0);
    const { result, session } = await start({ action: after(100, taken) });

    session.confirm();
    expect(await at(session, MIN_BOOKING_MS)).toBe('rejected');
    expect(session.taken()).toBe(true);

    session.searchAgain();
    await expect(result).resolves.toEqual({ status: 'failed', outcome: taken, next: 'search' });
  });

  it('money due without a card: confirm does nothing', async () => {
    const action = after(0, outcome(1, 1));
    const { session } = await start({ payment: { credits: 0, cardAmount: 14, method: null }, methods: [], action });

    expect(session.canConfirm()).toBe(false);
    session.confirm();

    expect(session.phase()).toBe('confirm');
    expect(action).not.toHaveBeenCalled();
  });

  it('a modal closed from outside after the result keeps that result', async () => {
    const done = outcome(1, 1);
    const { result, session } = await start({ action: after(100, done) });
    session.confirm();
    await at(session, MIN_BOOKING_MS);

    externalDismiss();
    await expect(result).resolves.toEqual({ status: 'booked', outcome: done, next: 'bookings' });
  });
});
