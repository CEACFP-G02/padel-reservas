import { TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';

import { PaymentMethod } from '../../../shared/models';
import { bookingFixture } from '../../../testing/fixtures';
import { textOf } from '../../../testing/text';
import { BookingGroupOutcome } from '../booking.facade';
import { BookingProgressModalComponent } from './booking-progress.modal';
import { BookingPhase, BookingProgressRequest, BookingProgressSession, timingFor } from './booking-progress.service';

describe('BookingProgressModalComponent', () => {
  const visa: PaymentMethod = { id: 7, brand: 'VISA', last4: '4242', expiry: '2028-12', default: true };
  const master: PaymentMethod = { id: 8, brand: 'MASTERCARD', last4: '4444', expiry: '2029-01', default: false };
  const slots = [{ start: '18:00', end: '19:00' }];
  const pc01 = { id: 1, name: 'PC-01', slots, price: 14 };
  const pe03 = { id: 3, name: 'PE-03', slots, price: 14 };
  const pc02 = { id: 2, name: 'PC-02', slots, price: 14 };
  const plain = (text: string) => text.replace(/\s/g, ' ');

  const paid = (courtId: number, name: string, creditsUsed: number, amountCharged: number) =>
    bookingFixture({
      id: 5000 + courtId,
      courtId,
      courtName: name,
      payment: { creditsUsed, slotsChargedInMoney: creditsUsed ? 0 : 1, amountCharged, paymentMethodId: null, chargeReference: null },
    });

  function render(request: Partial<BookingProgressRequest> = {}) {
    const session = new BookingProgressSession(
      {
        date: '2026-11-13',
        courts: [pc01],
        payment: { credits: 1, cardAmount: 0, method: null },
        methods: [visa, master],
        action: vi.fn(() => new Promise<BookingGroupOutcome>(() => undefined)),
        ...request,
      },
      timingFor(false),
    );
    TestBed.configureTestingModule({ imports: [BookingProgressModalComponent], providers: [provideIonicAngular()] });
    const fixture = TestBed.createComponent(BookingProgressModalComponent);
    fixture.componentRef.setInput('session', session);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const q = (id: string) => element.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    const all = (id: string) => [...element.querySelectorAll(`[data-testid="${id}"]`)].map((e) => plain(textOf(e)));
    const show = (phase: BookingPhase, outcome: BookingGroupOutcome | null = null, message: string | null = null) => {
      session.outcome.set(outcome);
      session.message.set(message);
      session.phase.set(phase);
      fixture.detectChanges();
    };
    return { session, fixture, element, q, all, show };
  }

  describe('confirm', () => {
    it('the bouncing ball, the date, one line per court and the credits, with Confirmar reserva / Cancelar', () => {
      const { q, all } = render();

      expect(q('ball-animation')?.classList).not.toContain('dropped');
      expect(textOf(q('date'))).toBe('viernes, 13 de noviembre');
      expect(all('court-line')).toEqual(['PC-01 · 18:00–19:00 · 14,00 €']);
      expect(textOf(q('payment-line'))).toBe('1 crédito');
      expect(textOf(q('confirm'))).toBe('Confirmar reserva');
      expect(textOf(q('cancel'))).toBe('Cancelar');
      expect(q('card-options')).toBeNull();
    });

    it('mixed: credits plus the card amount, naming the card, and the card list', () => {
      const { q, all } = render({ courts: [pc01, pe03], payment: { credits: 1, cardAmount: 14, method: visa } });

      expect(all('court-line')).toEqual(['PC-01 · 18:00–19:00 · 14,00 €', 'PE-03 · 18:00–19:00 · 14,00 €']);
      expect(plain(textOf(q('payment-line')))).toBe('1 crédito + 14,00 € con tarjeta Visa •••• 4242');
      expect(all('card-option')).toEqual(['Visa •••• 4242 Predeterminada', 'Mastercard •••• 4444']);
    });

    it('card only', () => {
      const { q } = render({ courts: [pc01, pe03], payment: { credits: 0, cardAmount: 28, method: visa } });

      expect(plain(textOf(q('payment-line')))).toBe('28,00 € con tarjeta Visa •••• 4242');
    });

    it('picking another card changes the payment line', () => {
      const { q, fixture } = render({ payment: { credits: 0, cardAmount: 14, method: visa } });

      (q('card-options')?.querySelector('ion-radio-group') as HTMLElement).dispatchEvent(
        new CustomEvent('ionChange', { detail: { value: 8 } }),
      );
      fixture.detectChanges();

      expect(plain(textOf(q('payment-line')))).toBe('14,00 € con tarjeta Mastercard •••• 4444');
    });

    it('money due without cards: asks to add one and cannot confirm', () => {
      const { q, element } = render({ payment: { credits: 0, cardAmount: 14, method: null }, methods: [] });

      expect(element.textContent).toContain('Añade una tarjeta en Monedero para pagar el importe.');
      expect((q('confirm') as HTMLButtonElement).disabled).toBe(true);
    });

    it('after "Cambiar tarjeta" the card list is highlighted', () => {
      const { q, session, fixture } = render({ payment: { credits: 0, cardAmount: 14, method: visa } });

      session.changeCard();
      fixture.detectChanges();

      expect(q('card-options')?.classList).toContain('attention');
    });

    it('the buttons confirm and cancel the session', () => {
      const { q, session } = render();
      const confirm = vi.spyOn(session, 'confirm');
      const cancel = vi.spyOn(session, 'cancel');

      q('confirm')?.click();
      q('cancel')?.click();

      expect(confirm).toHaveBeenCalled();
      expect(cancel).toHaveBeenCalled();
    });
  });

  it('booking: the ball keeps bouncing with "Reservando tu pista…", and no buttons', () => {
    const { q, show, element } = render();
    show('booking');

    expect(q('ball-animation')).not.toBeNull();
    expect(textOf(q('title'))).toBe('Reservando tu pista…');
    expect(element.querySelectorAll('ion-button')).toHaveLength(0);
  });

  it('booking several courts says "Reservando tus pistas…"', () => {
    const { q, show } = render({ courts: [pc01, pe03] });
    show('booking');

    expect(textOf(q('title'))).toBe('Reservando tus pistas…');
  });

  it('charging: the bank visuals with the card and the card amount', () => {
    const { q, show } = render({ payment: { credits: 1, cardAmount: 14, method: visa } });
    show('charging');

    expect(q('bank-animation')).not.toBeNull();
    expect(textOf(q('title'))).toBe('Contactando con tu banco…');
    expect(textOf(q('card'))).toBe('Visa •••• 4242');
    expect(plain(textOf(q('amount')))).toBe('14,00 €');
  });

  it('success, one court: the drawn check, "¡Pista reservada!", how it was paid and Aceptar', () => {
    const { q, all, show, session } = render();
    const booked = paid(1, 'PC-01', 1, 0);
    show('success', {
      results: [{ courtId: 1, booking: booked, reason: null }],
      booked: [booked],
      creditsUsed: 1,
      amountCharged: 0,
      error: null,
      failureKind: null,
      slotTaken: false,
    });
    const accept = vi.spyOn(session, 'accept');

    expect(q('check')).not.toBeNull();
    expect(textOf(q('title'))).toBe('¡Pista reservada!');
    expect(all('result-line')).toEqual(['✓ PC-01 1 crédito']);
    expect(q('paid')).toBeNull();
    q('accept')?.click();
    expect(accept).toHaveBeenCalled();
  });

  it('success, several courts: "¡Pistas reservadas!", every court and "Pagado: …" when money was charged', () => {
    const { q, all, show } = render({ courts: [pc01, pe03] });
    const a = paid(1, 'PC-01', 1, 0);
    const b = paid(3, 'PE-03', 0, 14);
    show('success', {
      results: [
        { courtId: 1, booking: a, reason: null },
        { courtId: 3, booking: b, reason: null },
      ],
      booked: [a, b],
      creditsUsed: 1,
      amountCharged: 14,
      error: null,
      failureKind: null,
      slotTaken: false,
    });

    expect(textOf(q('title'))).toBe('¡Pistas reservadas!');
    expect(all('result-line')).toEqual(['✓ PC-01 1 crédito', '✓ PE-03 14,00 € con tarjeta']);
    expect(plain(textOf(q('paid')))).toBe('Pagado: 1 crédito + 14,00 € con tarjeta');
  });

  it('partial: the ball drops, "Reservadas 1 de 3 pistas", ✓/✗ with reasons, Ver mis reservas / Cerrar', () => {
    const { q, element, show, session } = render({ courts: [pc01, pc02, pe03] });
    const a = paid(1, 'PC-01', 1, 0);
    show(
      'partial',
      {
        results: [
          { courtId: 1, booking: a, reason: null },
          { courtId: 2, booking: null, reason: 'Pista ocupada' },
          { courtId: 3, booking: null, reason: 'No se ha intentado' },
        ],
        booked: [a],
        creditsUsed: 1,
        amountCharged: 0,
        error: 'x',
        failureKind: 'rejected',
        slotTaken: true,
      },
      'x',
    );
    const myBookings = vi.spyOn(session, 'myBookings');
    const close = vi.spyOn(session, 'close');
    const rows = [...element.querySelectorAll('[data-testid="result-line"]')].map((row) => ({
      ok: row.classList.contains('ok'),
      text: plain(textOf(row)),
    }));

    expect(q('ball-animation')?.classList).toContain('dropped');
    expect(textOf(q('title'))).toBe('Reservadas 1 de 3 pistas');
    expect(rows).toEqual([
      { ok: true, text: '✓ PC-01 1 crédito' },
      { ok: false, text: '✗ PC-02 Pista ocupada' },
      { ok: false, text: '✗ PE-03 No se ha intentado' },
    ]);
    q('my-bookings')?.click();
    q('close')?.click();
    expect(myBookings).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('declined: a cross, "Pago rechazado", the reason, Cambiar tarjeta and Cerrar', () => {
    const { q, show, session } = render({ payment: { credits: 0, cardAmount: 14, method: visa } });
    show('declined', null, 'Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');
    const changeCard = vi.spyOn(session, 'changeCard');

    expect(q('cross')).not.toBeNull();
    expect(textOf(q('title'))).toBe('Pago rechazado');
    expect(textOf(q('message'))).toBe('Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');
    expect(q('close')).not.toBeNull();
    q('change-card')?.click();
    expect(changeCard).toHaveBeenCalled();
  });

  it('error: a warning, "No se pudo completar la reserva", Reintentar and Cerrar', () => {
    const { q, show, session } = render();
    show('error', null, 'No se pudo crear la reserva.');
    const retry = vi.spyOn(session, 'retry');

    expect(q('warning')).not.toBeNull();
    expect(textOf(q('title'))).toBe('No se pudo completar la reserva');
    expect(textOf(q('message'))).toBe('No se pudo crear la reserva.');
    expect(q('close')).not.toBeNull();
    q('retry')?.click();
    expect(retry).toHaveBeenCalled();
  });

  it('a slot taken on the only court: "Pista ocupada" with Volver a buscar', () => {
    const { q, show, session } = render();
    show(
      'rejected',
      {
        results: [{ courtId: 1, booking: null, reason: 'Pista ocupada' }],
        booked: [],
        creditsUsed: 0,
        amountCharged: 0,
        error: 'Ese turno ya no está libre en esa pista. Vuelve a buscar.',
        failureKind: 'rejected',
        slotTaken: true,
      },
      'Ese turno ya no está libre en esa pista. Vuelve a buscar.',
    );
    const searchAgain = vi.spyOn(session, 'searchAgain');

    expect(textOf(q('title'))).toBe('Pista ocupada');
    expect(textOf(q('message'))).toBe('Ese turno ya no está libre en esa pista. Vuelve a buscar.');
    q('search-again')?.click();
    expect(searchAgain).toHaveBeenCalled();
  });

  it('another refusal: "No se pudo reservar" with Volver a buscar', () => {
    const { q, show } = render();
    show('rejected', null, 'Ese turno ya no se puede reservar. Vuelve a buscar.');

    expect(textOf(q('title'))).toBe('No se pudo reservar');
    expect(q('search-again')).not.toBeNull();
  });

  it('announces each phase politely to screen readers', () => {
    const { element } = render();
    expect(element.querySelector('[aria-live="polite"]')).not.toBeNull();
  });
});
