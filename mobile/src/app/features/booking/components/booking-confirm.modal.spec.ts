import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController, provideIonicAngular } from '@ionic/angular';

import { Booking, Court, CreateBookingRequest, PaymentMethod, Schedule, SlotResponse } from '../../../shared/models';
import { bookingFixture, courtFixture, scheduleFixture } from '../../../testing/fixtures';
import { PaymentProgressService } from '../../../shared/payment/payment-progress.service';
import { fakePaymentProgress } from '../../../testing/fake-payment-progress';
import { textOf } from '../../../testing/text';
import { CourtFacade } from '../../court/court.facade';
import { PaymentMethodFacade } from '../../payment-method/payment-method.facade';
import { WalletFacade } from '../../wallet/wallet.facade';
import { BookingFacade, BookingGroupOutcome, BookingGroupRequest } from '../booking.facade';
import { BookingConfirmModalComponent } from './booking-confirm.modal';

describe('BookingConfirmModalComponent', () => {
  type CreateBooking = (request: CreateBookingRequest) => Promise<Booking | null>;
  let createBooking: ReturnType<typeof vi.fn<CreateBooking>>;
  let error: ReturnType<typeof signal<string | null>>;
  let slotTaken: ReturnType<typeof signal<boolean>>;
  let dismiss: ReturnType<typeof vi.fn>;
  let balance: ReturnType<typeof signal<number | null>>;
  let methods: ReturnType<typeof signal<PaymentMethod[]>>;
  let refreshBalance: ReturnType<typeof vi.fn>;
  let listMethods: ReturnType<typeof vi.fn>;
  let failureKind: ReturnType<typeof signal<'declined' | 'rejected' | 'failed' | null>>;
  let payment: ReturnType<typeof fakePaymentProgress>;
  type BookMany = (group: BookingGroupRequest) => Promise<BookingGroupOutcome>;
  let bookMany: ReturnType<typeof vi.fn<BookMany>>;
  let courts: ReturnType<typeof signal<Court[]>>;
  let schedules: ReturnType<typeof signal<Record<number, Schedule>>>;
  let listCourts: ReturnType<typeof vi.fn>;
  const visa: PaymentMethod = { id: 7, brand: 'VISA', last4: '4242', expiry: '2028-12', default: true };
  const master: PaymentMethod = { id: 8, brand: 'MASTERCARD', last4: '4444', expiry: '2029-01', default: false };

  function slot(courtIds: number[]): SlotResponse {
    return { start: '07:00', end: '08:00', courtsFree: courtIds.length, courtIds, price: 16 };
  }

  function render(courtIds: number[]) {
    TestBed.configureTestingModule({
      imports: [BookingConfirmModalComponent],
      providers: [
        provideIonicAngular(),
        {
          provide: BookingFacade,
          useValue: { createBooking, bookMany, error, slotTaken, failureKind, loading: signal(false) },
        },
        { provide: CourtFacade, useValue: { courts, schedules, listCourts } },
        { provide: PaymentProgressService, useValue: payment },
        { provide: ModalController, useValue: { dismiss } },
        { provide: WalletFacade, useValue: { balance, refreshBalance } },
        {
          provide: PaymentMethodFacade,
          useValue: { methods, loaded: signal(true), listMethods },
        },
      ],
    });
    const fixture = TestBed.createComponent(BookingConfirmModalComponent);
    fixture.componentRef.setInput('date', '2026-06-08');
    fixture.componentRef.setInput('slot', slot(courtIds));
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';
  const click = (fixture: { nativeElement: HTMLElement }, testId: string) =>
    (fixture.nativeElement.querySelector(`[data-testid="${testId}"]`) as HTMLElement).click();

  beforeEach(() => {
    createBooking = vi.fn<CreateBooking>().mockResolvedValue(bookingFixture());
    error = signal<string | null>(null);
    slotTaken = signal(false);
    dismiss = vi.fn().mockResolvedValue(true);
    balance = signal<number | null>(3);
    methods = signal<PaymentMethod[]>([visa, master]);
    refreshBalance = vi.fn().mockResolvedValue(undefined);
    listMethods = vi.fn().mockResolvedValue(undefined);
    failureKind = signal<'declined' | 'rejected' | 'failed' | null>(null);
    payment = fakePaymentProgress();
    bookMany = vi.fn<BookMany>();
    courts = signal<Court[]>([]);
    schedules = signal<Record<number, Schedule>>({});
    listCourts = vi.fn().mockResolvedValue(undefined);
  });

  it('shows the date, time, court and price to confirm', () => {
    const fixture = render([3]);

    expect(text(fixture)).toContain('Confirmar reserva');
    expect(text(fixture)).toContain('lunes, 8 de junio');
    expect(text(fixture)).toContain('07:00 – 08:00');
    expect(text(fixture)).toContain('Pista 3');
    expect(text(fixture)).toContain('16,00\u00a0€');
  });

  it('books the only free court and closes with the booking', async () => {
    const fixture = render([3]);

    click(fixture, 'confirm-booking');
    await fixture.whenStable();

    expect(createBooking).toHaveBeenCalledWith({ courtId: 3, date: '2026-06-08', slots: [{ start: '07:00', end: '08:00' }] });
    expect(dismiss).toHaveBeenCalledWith(bookingFixture(), 'booked');
  });

  const check = (fixture: ComponentFixture<BookingConfirmModalComponent>, index: number, checked = true) => {
    const options = fixture.nativeElement.querySelectorAll('[data-testid="court-option"]');
    options[index].dispatchEvent(new CustomEvent('ionChange', { detail: { checked } }));
    fixture.detectChanges();
  };
  const confirmButton = (fixture: { nativeElement: HTMLElement }) =>
    fixture.nativeElement.querySelector('[data-testid="confirm-booking"]') as HTMLButtonElement;

  it('lets the client choose among several free courts and books the chosen one', async () => {
    const fixture = render([1, 3]);
    const options = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="court-option"]')) as HTMLElement[];
    expect(options.map((o) => o.querySelector('.court-name')?.textContent?.trim())).toEqual(['Pista 1', 'Pista 3']);

    check(fixture, 1);
    click(fixture, 'confirm-booking');
    await fixture.whenStable();

    expect(createBooking).toHaveBeenCalledWith(expect.objectContaining({ courtId: 3 }));
    expect(bookMany).not.toHaveBeenCalled();
  });

  it('several free courts start unchecked, and nothing can be booked until one is checked', () => {
    const fixture = render([1, 3]);

    expect(confirmButton(fixture).disabled).toBe(true);
    expect(textOf(confirmButton(fixture))).toBe('Reservar');
    expect(textOf(fixture.nativeElement.querySelector('[data-testid="group-summary"]'))).toBe('Elige una o más pistas');

    check(fixture, 0);
    expect(confirmButton(fixture).disabled).toBe(false);
    expect(textOf(confirmButton(fixture))).toBe('Reservar Pista 1');
  });

  it('closes as taken when the slot was just booked by someone else (409)', async () => {
    createBooking.mockImplementation(async () => {
      error.set('Ese turno ya no está libre en esa pista. Vuelve a buscar.');
      slotTaken.set(true);
      return null;
    });
    const fixture = render([3]);

    click(fixture, 'confirm-booking');
    await fixture.whenStable();

    expect(dismiss).toHaveBeenCalledWith(null, 'taken');
  });

  it('stays open showing the API error for any other failure', async () => {
    createBooking.mockImplementation(async () => {
      error.set('No se pudo crear la reserva.');
      return null;
    });
    const fixture = render([3]);

    click(fixture, 'confirm-booking');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dismiss).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('No se pudo crear la reserva.');
  });

  it('can be cancelled without booking', () => {
    const fixture = render([3]);

    click(fixture, 'cancel-booking');

    expect(createBooking).not.toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledWith(null, 'cancel');
  });

  describe('paying credit first, then a card', () => {
    const split = (fixture: { nativeElement: HTMLElement }) =>
      textOf(fixture.nativeElement.querySelector('[data-testid="payment-split"]'));
    const cardOptions = (fixture: { nativeElement: HTMLElement }) =>
      (Array.from(fixture.nativeElement.querySelectorAll('[data-testid="card-option"]')) as HTMLElement[]).map((o) =>
        textOf(o),
      );

    it('loads the balance and the cards when it opens', () => {
      render([3]);

      expect(refreshBalance).toHaveBeenCalled();
      expect(listMethods).toHaveBeenCalled();
    });

    it('fully by credit: shows 1 credit and nothing to charge, needs no card and sends none', async () => {
      const fixture = render([3]);

      expect(split(fixture)).toBe('Créditos usados 1 Importe a cobrar 0,00 €');
      expect(cardOptions(fixture)).toEqual([]);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(createBooking).toHaveBeenCalledWith({ courtId: 3, date: '2026-06-08', slots: [{ start: '07:00', end: '08:00' }] });
      expect(payment.run).not.toHaveBeenCalled();
      expect(refreshBalance).toHaveBeenCalledTimes(2);
      expect(dismiss).toHaveBeenCalledWith(bookingFixture(), 'booked');
    });

    it('without credit: shows the amount, preselects the default card and sends it', async () => {
      balance.set(0);
      const fixture = render([3]);

      expect(split(fixture)).toBe('Créditos usados 0 Importe a cobrar 16,00 €');
      expect(cardOptions(fixture)).toEqual(['VISA •••• 4242 Predeterminada', 'MASTERCARD •••• 4444']);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(createBooking).toHaveBeenCalledWith(expect.objectContaining({ paymentMethodId: 7 }));
    });

    it('without credit: books with the card the client picks', async () => {
      balance.set(0);
      const fixture = render([3]);

      fixture.componentInstance['cardId'].set(8);
      fixture.detectChanges();
      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(createBooking).toHaveBeenCalledWith(expect.objectContaining({ paymentMethodId: 8 }));
    });

    it('without credit and without cards: asks to add one in Monedero and cannot book', () => {
      balance.set(0);
      methods.set([]);
      const fixture = render([3]);

      expect(text(fixture)).toContain('Añade una tarjeta en Monedero para pagar el importe.');
      expect(fixture.nativeElement.querySelector('[data-testid="confirm-booking"]').disabled).toBe(true);
    });

    it('cannot book until the balance is known', () => {
      balance.set(null);
      const fixture = render([3]);

      expect(fixture.nativeElement.querySelector('[data-testid="confirm-booking"]').disabled).toBe(true);
    });

    it('a declined card stays open with "Pago rechazado" so another card can be tried', async () => {
      balance.set(0);
      createBooking.mockImplementation(async () => {
        error.set('Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');
        return null;
      });
      const fixture = render([3]);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();
      fixture.detectChanges();

      expect(dismiss).not.toHaveBeenCalled();
      expect(text(fixture)).toContain('Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');
    });

    it('a money remainder is paid inside the bank progress with the amount and the chosen card', async () => {
      balance.set(0);
      const fixture = render([3]);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(payment.run).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 16, method: { brand: 'VISA', last4: '4242' } }),
      );
      expect(createBooking).toHaveBeenCalledWith(expect.objectContaining({ paymentMethodId: 7 }));
      expect(refreshBalance).toHaveBeenCalledTimes(2);
      expect(dismiss).toHaveBeenCalledWith(bookingFixture(), 'booked');
    });

    it('the action tells a declined card apart for the progress modal', async () => {
      balance.set(0);
      createBooking.mockImplementation(async () => {
        error.set('Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');
        failureKind.set('declined');
        return null;
      });
      let thrown: unknown;
      payment.run.mockImplementation(async (request) => {
        await request.action().catch((e: unknown) => (thrown = e));
        return { status: 'declined', message: 'x' };
      });
      const fixture = render([3]);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(thrown).toEqual(expect.objectContaining({ kind: 'declined' }));
    });

    it('Cambiar tarjeta returns to the card choice, highlighted, with the reason', async () => {
      balance.set(0);
      payment.run.mockResolvedValue({ status: 'declined', message: 'Pago rechazado: la reserva no se ha hecho.' });
      const fixture = render([3]);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();
      fixture.detectChanges();

      expect(dismiss).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('[data-testid="card-options"]').classList).toContain('attention');
      expect(text(fixture)).toContain('Pago rechazado: la reserva no se ha hecho.');
    });

    it('closing a failed payment stays here with the reason and no highlight', async () => {
      balance.set(0);
      payment.run.mockResolvedValue({ status: 'error', message: 'No se pudo crear la reserva.' });
      const fixture = render([3]);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();
      fixture.detectChanges();

      expect(dismiss).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('[data-testid="card-options"]').classList).not.toContain('attention');
      expect(text(fixture)).toContain('No se pudo crear la reserva.');
    });

    it('a slot taken meanwhile closes as taken, with nothing charged', async () => {
      balance.set(0);
      createBooking.mockImplementation(async () => {
        slotTaken.set(true);
        return null;
      });
      const fixture = render([3]);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(dismiss).toHaveBeenCalledWith(null, 'taken');
    });
  });
  describe('several courts in one checkout', () => {
    const plain = (text: string) => text.replace(/\s/g, ' ');
    const byTestId = (fixture: { nativeElement: HTMLElement }, testId: string) =>
      plain(textOf(fixture.nativeElement.querySelector(`[data-testid="${testId}"]`)));
    const outcome = (overrides: Partial<BookingGroupOutcome> = {}): BookingGroupOutcome => ({
      results: [],
      booked: [bookingFixture()],
      creditsUsed: 0,
      amountCharged: 0,
      paymentStatus: null,
      error: null,
      ...overrides,
    });

    beforeEach(() => {
      courts.set([
        courtFixture({ id: 1, name: 'Pista Central', indoor: true }),
        courtFixture({ id: 3, name: 'Pista 3', indoor: false }),
      ]);
      schedules.set({ 1: scheduleFixture({ price: 14 }), 3: scheduleFixture({ price: 14 }) });
      bookMany.mockResolvedValue(outcome());
    });

    it('loads the courts for their names, kind and price', () => {
      const fixture = render([1, 3]);
      const rows = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="court-row"]')) as HTMLElement[];

      expect(listCourts).toHaveBeenCalled();
      expect(rows.map((row) => plain(textOf(row)))).toEqual([
        'Pista Central Cristal · Cubierta 14,00 €',
        'Pista 3 Cristal · Exterior 14,00 €',
      ]);
    });

    it('the bar sums the checked courts and the button names how many', () => {
      balance.set(0);
      const fixture = render([1, 3]);
      check(fixture, 0);
      check(fixture, 1);

      expect(byTestId(fixture, 'group-summary')).toBe('2 pistas · 1 turno · 28,00 €');
      expect(byTestId(fixture, 'group-payment')).toBe('28,00 € con tarjeta');
      expect(textOf(confirmButton(fixture))).toBe('Reservar 2 pistas');

      check(fixture, 0, false);
      expect(byTestId(fixture, 'group-summary')).toBe('1 pista · 1 turno · 14,00 €');
      expect(textOf(confirmButton(fixture))).toBe('Reservar Pista 3');
    });

    it.each([
      [2, 'Se usarán 2 créditos', 'Créditos usados 2 Importe a cobrar 0,00 €'],
      [1, '1 crédito + 14,00 € con tarjeta', 'Créditos usados 1 Importe a cobrar 14,00 €'],
    ])('with a balance of %s the bar reads "%s"', (credits, line, split) => {
      balance.set(credits);
      const fixture = render([1, 3]);
      check(fixture, 0);
      check(fixture, 1);

      expect(byTestId(fixture, 'group-payment')).toBe(line);
      expect(byTestId(fixture, 'payment-split')).toBe(split);
    });

    it('lists every checked court with its slot and how it is paid', () => {
      balance.set(1);
      const fixture = render([1, 3]);
      check(fixture, 0);
      check(fixture, 1);
      const lines = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="group-line"]')) as HTMLElement[];

      expect(lines.map((line) => plain(textOf(line)))).toEqual([
        'Pista Central 07:00 – 08:00 1 crédito 14,00 €',
        'Pista 3 07:00 – 08:00 14,00 € con tarjeta 14,00 €',
      ]);
    });

    it('all by credit: books the courts in the order shown, with no card, and closes with the group result', async () => {
      const fixture = render([1, 3]);
      check(fixture, 1);
      check(fixture, 0);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(createBooking).not.toHaveBeenCalled();
      expect(bookMany).toHaveBeenCalledWith({ courtIds: [1, 3], date: '2026-06-08', slots: [{ start: '07:00', end: '08:00' }] });
      expect(refreshBalance).toHaveBeenCalledTimes(2);
      expect(dismiss).toHaveBeenCalledWith(outcome(), 'group');
    });

    it('money due: sends the chosen card and the total to charge', async () => {
      balance.set(1);
      const fixture = render([1, 3]);
      check(fixture, 0);
      check(fixture, 1);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(bookMany).toHaveBeenCalledWith({
        courtIds: [1, 3],
        date: '2026-06-08',
        slots: [{ start: '07:00', end: '08:00' }],
        paymentMethodId: 7,
        charge: { amount: 14, method: { brand: 'VISA', last4: '4242' } },
      });
    });

    it('a partial result also closes with the group result', async () => {
      const partial = outcome({ error: 'Ese turno ya no está libre en esa pista. Vuelve a buscar.' });
      bookMany.mockResolvedValue(partial);
      const fixture = render([1, 3]);
      check(fixture, 0);
      check(fixture, 1);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(dismiss).toHaveBeenCalledWith(partial, 'group');
    });

    it('the first court taken: closes as taken, as for one court', async () => {
      bookMany.mockImplementation(async () => {
        slotTaken.set(true);
        return outcome({ booked: [], error: 'x' });
      });
      const fixture = render([1, 3]);
      check(fixture, 0);
      check(fixture, 1);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();

      expect(dismiss).toHaveBeenCalledWith(null, 'taken');
    });

    it('the first card declined: stays open with the card choice highlighted and the reason', async () => {
      balance.set(0);
      bookMany.mockResolvedValue(
        outcome({ booked: [], paymentStatus: 'declined', error: 'Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.' }),
      );
      const fixture = render([1, 3]);
      check(fixture, 0);
      check(fixture, 1);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();
      fixture.detectChanges();

      expect(dismiss).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('[data-testid="card-options"]').classList).toContain('attention');
      expect(text(fixture)).toContain('Pago rechazado: la reserva no se ha hecho. Prueba con otra tarjeta.');
    });

    it('another first failure: stays open with the reason', async () => {
      bookMany.mockResolvedValue(outcome({ booked: [], error: 'No se pudo crear la reserva.' }));
      const fixture = render([1, 3]);
      check(fixture, 0);
      check(fixture, 1);

      click(fixture, 'confirm-booking');
      await fixture.whenStable();
      fixture.detectChanges();

      expect(dismiss).not.toHaveBeenCalled();
      expect(text(fixture)).toContain('No se pudo crear la reserva.');
    });
  });
});
