import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';

import { AvailabilityQuery, AvailabilityResponse, Court, PaymentMethod, Schedule, SlotResponse } from '../../../shared/models';
import { toIsoDate } from '../../../shared/util/date';
import { bookingFixture, courtFixture, scheduleFixture } from '../../../testing/fixtures';
import { textOf } from '../../../testing/text';
import { BookingFacade, BookingGroupOutcome, BookingGroupRequest } from '../../booking/booking.facade';
import { BookingProgressRequest, BookingProgressResult, BookingProgressService } from '../../booking/progress/booking-progress.service';
import { CourtFacade } from '../../court/court.facade';
import { PaymentMethodFacade } from '../../payment-method/payment-method.facade';
import { WalletFacade } from '../../wallet/wallet.facade';
import { AvailabilityFacade } from '../availability.facade';
import { ActiveClubStore } from '../../../core/club/active-club.store';
import { AvailabilitySearchPage } from './availability-search.page';

describe('AvailabilitySearchPage', () => {
  const today = toIsoDate(new Date());
  const inDays = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return toIsoDate(d);
  };
  const visa: PaymentMethod = { id: 7, brand: 'VISA', last4: '4242', expiry: '2028-12', default: true };
  const master: PaymentMethod = { id: 8, brand: 'MASTERCARD', last4: '4444', expiry: '2029-01', default: false };

  const result = signal<AvailabilityResponse | null>(null);
  const getAvailability = vi.fn<(query: AvailabilityQuery) => Promise<void>>().mockResolvedValue();
  const refresh = vi.fn<() => Promise<void>>().mockResolvedValue();
  const facade = {
    query: signal<AvailabilityQuery | null>(null),
    result,
    loading: signal(false),
    error: signal<string | null>(null),
    showAlternatives: computed(() => result()?.available === false),
    getAvailability,
    refresh,
  };

  type Run = (request: BookingProgressRequest) => Promise<BookingProgressResult>;
  type BookMany = (group: BookingGroupRequest) => Promise<BookingGroupOutcome>;
  let run: ReturnType<typeof vi.fn<Run>>;
  let bookMany: ReturnType<typeof vi.fn<BookMany>>;
  let balance: ReturnType<typeof signal<number | null>>;
  let refreshBalance: ReturnType<typeof vi.fn>;
  let methods: ReturnType<typeof signal<PaymentMethod[]>>;
  let listMethods: ReturnType<typeof vi.fn>;
  let courts: ReturnType<typeof signal<Court[]>>;
  let schedules: ReturnType<typeof signal<Record<number, Schedule>>>;
  let listCourts: ReturnType<typeof vi.fn>;

  function slot(courtIds: number[], start = '07:00', end = '08:00'): SlotResponse {
    return { start, end, courtsFree: courtIds.length, courtIds, price: 16 };
  }

  function render() {
    TestBed.configureTestingModule({
      imports: [AvailabilitySearchPage],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        { provide: AvailabilityFacade, useValue: facade },
        { provide: BookingFacade, useValue: { bookMany } },
        { provide: BookingProgressService, useValue: { run } },
        { provide: WalletFacade, useValue: { balance, refreshBalance } },
        { provide: PaymentMethodFacade, useValue: { methods, listMethods } },
        { provide: CourtFacade, useValue: { courts, schedules, listCourts } },
      ],
    });
    const fixture = TestBed.createComponent(AvailabilitySearchPage);
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: { nativeElement: HTMLElement }) => (fixture.nativeElement.textContent ?? '') as string;

  beforeEach(() => {
    result.set(null);
    getAvailability.mockClear();
    refresh.mockClear();
    run = vi.fn<Run>().mockResolvedValue({ status: 'cancelled', outcome: null, next: null });
    bookMany = vi.fn<BookMany>();
    balance = signal<number | null>(3);
    refreshBalance = vi.fn().mockResolvedValue(undefined);
    methods = signal<PaymentMethod[]>([visa, master]);
    listMethods = vi.fn().mockResolvedValue(undefined);
    courts = signal<Court[]>([]);
    schedules = signal<Record<number, Schedule>>({});
    listCourts = vi.fn().mockResolvedValue(undefined);
  });

  describe('search', () => {
    it('searches today for one court by default', () => {
      const fixture = render();
      (fixture.nativeElement.querySelector('[data-testid="search"]') as HTMLElement).click();
      expect(getAvailability).toHaveBeenCalledWith({ date: today, courts: 1 });
    });

    it('searches with the chosen date and number of courts', () => {
      const page = render().componentInstance;
      page['date'].set('2026-06-08');
      page['courts'].set(2);
      page['search']();
      expect(getAvailability).toHaveBeenCalledWith({ date: '2026-06-08', courts: 2 });
    });

    it('offers 1 to 4 courts', () => {
      expect(render().componentInstance['courtOptions']).toEqual([1, 2, 3, 4]);
    });
  });

  describe('results', () => {
    it('lists each matching slot with its time, free courts and price', () => {
      const fixture = render();
      result.set({
        requestedDate: '2026-06-08',
        courtsRequested: 2,
        available: true,
        slots: [slot([1, 2, 3]), slot([2, 4], '08:00', '09:00')],
        alternativeDays: [],
      });
      fixture.detectChanges();

      const slots = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="slot"]')) as HTMLElement[];
      expect(slots).toHaveLength(2);
      expect(slots[0].textContent).toContain('07:00 – 08:00');
      expect(slots[0].textContent).toContain('Pistas 1, 2, 3');
      expect(slots[0].textContent).toContain('16,00\u00a0€');
      expect(slots[1].textContent).toContain('Pistas 2, 4');
      expect(text(fixture)).not.toContain('Días cercanos');
    });

    it('offers the nearby days as chips when the day is full, and searches one when tapped', () => {
      const fixture = render();
      fixture.componentInstance['courts'].set(2);
      result.set({
        requestedDate: inDays(1),
        courtsRequested: 2,
        available: false,
        slots: [],
        alternativeDays: [
          { date: inDays(2), freeSlotCount: 5 },
          { date: inDays(3), freeSlotCount: 1 },
        ],
      });
      fixture.detectChanges();

      expect(text(fixture)).toContain('No hay 2 pistas libres a la vez ese día');
      const chips = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="alternative-day"]')) as HTMLElement[];
      expect(chips.map((c) => c.tagName.toLowerCase())).toEqual(['ion-chip', 'ion-chip']);
      expect(chips[0].textContent).toContain('5 turnos');
      expect(chips[1].textContent).toContain('1 turno');

      chips[1].click();

      expect(fixture.componentInstance['date']()).toBe(inDays(3));
      expect(getAvailability).toHaveBeenLastCalledWith({ date: inDays(3), courts: 2 });
    });

    it('never shows a past day as an alternative', () => {
      const fixture = render();
      result.set({
        requestedDate: today,
        courtsRequested: 1,
        available: false,
        slots: [],
        alternativeDays: [
          { date: inDays(-1), freeSlotCount: 3 },
          { date: today, freeSlotCount: 2 },
          { date: inDays(1), freeSlotCount: 4 },
        ],
      });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelectorAll('[data-testid="alternative-day"]')).toHaveLength(2);
    });

    it('says so when no nearby day has room either', () => {
      const fixture = render();
      result.set({ requestedDate: today, courtsRequested: 4, available: false, slots: [], alternativeDays: [] });
      fixture.detectChanges();

      expect(text(fixture)).toContain('Tampoco hay hueco en los días cercanos.');
    });
  });

  describe('choosing courts and booking', () => {
    const plain = (s: string) => s.replace(/\s/g, ' ');

    /** Renders a result with `slots` and taps the first one. */
    function withSlot(...slots: SlotResponse[]) {
      const fixture = render();
      result.set({ requestedDate: '2026-06-08', courtsRequested: 1, available: true, slots, alternativeDays: [] });
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('[data-testid="slot"]') as HTMLElement).click();
      fixture.detectChanges();
      const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
      const check = (index: number, checked = true) => {
        fixture.nativeElement
          .querySelectorAll('[data-testid="court-option"]')
          [index].dispatchEvent(new CustomEvent('ionChange', { detail: { checked } }));
        fixture.detectChanges();
      };
      const checkout = async () => {
        q('checkout')?.click();
        await fixture.whenStable();
      };
      return { fixture, q, check, checkout };
    }

    beforeEach(() => {
      courts.set([
        courtFixture({ id: 1, name: 'PC-01', indoor: true }),
        courtFixture({ id: 3, name: 'PE-03', indoor: false }),
      ]);
      schedules.set({ 1: scheduleFixture({ price: 14 }), 3: scheduleFixture({ price: 14 }) });
    });

    it('loads the courts, the balance and the cards', () => {
      withSlot(slot([1, 3]));

      expect(listCourts).toHaveBeenCalled();
      expect(refreshBalance).toHaveBeenCalled();
      expect(listMethods).toHaveBeenCalled();
    });

    it('tapping a slot shows its free courts as checkboxes with name, kind and price, all unchecked', () => {
      const { fixture, q } = withSlot(slot([1, 3]));
      const rows = [...fixture.nativeElement.querySelectorAll('[data-testid="court-row"]')].map((r) => plain(textOf(r)));

      expect(rows).toEqual(['PC-01 Cristal · Cubierta 14,00 €', 'PE-03 Cristal · Exterior 14,00 €']);
      expect((q('checkout') as HTMLButtonElement).disabled).toBe(true);
      expect(textOf(q('checkout'))).toBe('Reservar');
      expect(textOf(q('group-summary'))).toBe('Elige una o más pistas');
    });

    it('tapping the slot again closes it', () => {
      const { fixture, q } = withSlot(slot([1, 3]));

      (fixture.nativeElement.querySelector('[data-testid="slot"]') as HTMLElement).click();
      fixture.detectChanges();

      expect(q('court-picker')).toBeNull();
      expect(q('checkout')).toBeNull();
    });

    it('a slot with a single free court starts with it checked', () => {
      const { q } = withSlot(slot([3]));

      expect((q('checkout') as HTMLButtonElement).disabled).toBe(false);
      expect(textOf(q('checkout'))).toBe('Reservar PE-03');
    });

    it('the sticky bar sums the checked courts and names how many', () => {
      balance.set(0);
      const { q, check } = withSlot(slot([1, 3]));
      check(0);
      check(1);

      expect(plain(textOf(q('group-summary')))).toBe('2 pistas · 1 turno · 28,00 €');
      expect(plain(textOf(q('group-payment')))).toBe('28,00 € con tarjeta');
      expect(textOf(q('checkout'))).toBe('Reservar 2 pistas');

      check(0, false);
      expect(plain(textOf(q('group-summary')))).toBe('1 pista · 1 turno · 14,00 €');
      expect(textOf(q('checkout'))).toBe('Reservar PE-03');
    });

    it.each([
      [2, 'Se usarán 2 créditos'],
      [1, '1 crédito + 14,00 € con tarjeta'],
    ])('with a balance of %s the bar reads "%s"', (credits, line) => {
      balance.set(credits);
      const { q, check } = withSlot(slot([1, 3]));
      check(0);
      check(1);

      expect(plain(textOf(q('group-payment')))).toBe(line);
    });

    it('cannot book until the balance is known', () => {
      balance.set(null);
      const { q } = withSlot(slot([3]));

      expect((q('checkout') as HTMLButtonElement).disabled).toBe(true);
    });

    it('opens the booking progress with the courts in the order shown, the date and the expected split', async () => {
      balance.set(1);
      const { check, checkout } = withSlot(slot([1, 3]));
      check(1);
      check(0);

      await checkout();

      expect(run).toHaveBeenCalledWith(
        expect.objectContaining({
          date: '2026-06-08',
          courts: [
            { id: 1, name: 'PC-01', slots: [{ start: '07:00', end: '08:00' }], price: 14 },
            { id: 3, name: 'PE-03', slots: [{ start: '07:00', end: '08:00' }], price: 14 },
          ],
          payment: { credits: 1, cardAmount: 14, method: visa },
          methods: [visa, master],
        }),
      );
    });

    it('the progress action books every court with bookMany, with the card only when money is due', async () => {
      const { check, checkout } = withSlot(slot([1, 3]));
      check(0);
      check(1);
      await checkout();
      const { action } = run.mock.calls[0][0];

      await action(null);
      expect(bookMany).toHaveBeenLastCalledWith({ courtIds: [1, 3], date: '2026-06-08', slots: [{ start: '07:00', end: '08:00' }] });
      await action(8);
      expect(bookMany).toHaveBeenLastCalledWith(expect.objectContaining({ courtIds: [1, 3], paymentMethodId: 8 }));
    });

    it('a single court goes through the same progress', async () => {
      const { checkout } = withSlot(slot([3]));

      await checkout();

      expect(run).toHaveBeenCalledWith(expect.objectContaining({ courts: [expect.objectContaining({ id: 3 })] }));
    });

    it('cancelled: nothing changes', async () => {
      const { q, checkout } = withSlot(slot([3]));

      await checkout();

      expect(refresh).not.toHaveBeenCalled();
      expect(q('court-picker')).not.toBeNull();
    });

    it('Aceptar after booking: refreshes the slots and the balance and goes to Mis reservas', async () => {
      const booked: BookingGroupOutcome = {
        results: [{ courtId: 3, booking: bookingFixture(), reason: null }],
        booked: [bookingFixture()],
        creditsUsed: 1,
        amountCharged: 0,
        error: null,
        failureKind: null,
        slotTaken: false,
      };
      run.mockResolvedValue({ status: 'booked', outcome: booked, next: 'bookings' });
      const { q, checkout } = withSlot(slot([3]));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      refreshBalance.mockClear();

      await checkout();

      expect(refresh).toHaveBeenCalled();
      expect(refreshBalance).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith('/tabs/bookings');
      expect(q('court-picker')).toBeNull();
    });

    it('a partial result closed with Cerrar refreshes the slots and stays', async () => {
      run.mockResolvedValue({ status: 'partial', outcome: null, next: null });
      const { checkout } = withSlot(slot([3]));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      await checkout();

      expect(refresh).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('"Volver a buscar" repeats the search', async () => {
      run.mockResolvedValue({ status: 'failed', outcome: null, next: 'search' });
      const { checkout } = withSlot(slot([3]));

      await checkout();

      expect(refresh).toHaveBeenCalled();
    });

    it('a failure closed with Cerrar keeps the choice to try again', async () => {
      run.mockResolvedValue({ status: 'failed', outcome: null, next: null });
      const { q, checkout } = withSlot(slot([3]));

      await checkout();

      expect(refresh).not.toHaveBeenCalled();
      expect(q('court-picker')).not.toBeNull();
    });
  });

  it('reloads the courts on entering only after the active club changed', () => {
    const fixture = render();
    listCourts.mockClear();

    fixture.componentInstance.ionViewWillEnter();
    expect(listCourts).not.toHaveBeenCalled();

    const store = TestBed.inject(ActiveClubStore);
    store.select((store.activeClubId() ?? 0) + 1);
    fixture.componentInstance.ionViewWillEnter();
    expect(listCourts).toHaveBeenCalledTimes(1);
    localStorage.clear();
  });
});
