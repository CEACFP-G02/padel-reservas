import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalController, provideIonicAngular } from '@ionic/angular';

import { Court } from '../../../shared/models';
import { bookingFixture, courtFixture } from '../../../testing/fixtures';
import { textOf } from '../../../testing/text';
import { CourtFacade } from '../../court/court.facade';
import { BookingGroupOutcome } from '../booking.facade';
import { BookingGroupResultModalComponent } from './booking-group-result.modal';

describe('BookingGroupResultModalComponent', () => {
  let dismiss: ReturnType<typeof vi.fn>;
  const plain = (text: string) => text.replace(/\s/g, ' ');
  const booked = (
    courtId: number,
    creditsUsed: number,
    amountCharged: number,
  ) =>
    bookingFixture({
      id: 5000 + courtId,
      courtId,
      courtName: `Court ${courtId}`,
      payment: {
        creditsUsed,
        slotsChargedInMoney: 0,
        amountCharged,
        paymentMethodId: null,
        chargeReference: null,
      },
    });

  function render(outcome: BookingGroupOutcome, courts: Court[] = []) {
    TestBed.configureTestingModule({
      imports: [BookingGroupResultModalComponent],
      providers: [
        provideIonicAngular(),
        { provide: ModalController, useValue: { dismiss } },
        { provide: CourtFacade, useValue: { courts: signal(courts) } },
      ],
    });
    const fixture = TestBed.createComponent(BookingGroupResultModalComponent);
    fixture.componentRef.setInput('date', '2026-06-08');
    fixture.componentRef.setInput('slot', { start: '07:00', end: '08:00' });
    fixture.componentRef.setInput('outcome', outcome);
    fixture.detectChanges();
    return fixture;
  }

  const rows = (fixture: { nativeElement: HTMLElement }) =>
    (
      Array.from(
        fixture.nativeElement.querySelectorAll('[data-testid="group-result"]'),
      ) as HTMLElement[]
    ).map((row) => ({
      ok: row.classList.contains('ok'),
      text: plain(textOf(row)),
    }));
  const byTestId = (fixture: { nativeElement: HTMLElement }, testId: string) =>
    plain(
      textOf(fixture.nativeElement.querySelector(`[data-testid="${testId}"]`)),
    );

  beforeEach(() => {
    dismiss = vi.fn().mockResolvedValue(true);
  });

  it('every court booked: confirms them all with how each was paid', () => {
    const fixture = render({
      results: [
        { courtId: 1, booking: booked(1, 1, 0), reason: null },
        { courtId: 3, booking: booked(3, 0, 14), reason: null },
      ],
      booked: [booked(1, 1, 0), booked(3, 0, 14)],
      creditsUsed: 1,
      amountCharged: 14,
      paymentStatus: 'success',
      error: null,
    });

    expect(byTestId(fixture, 'group-title')).toBe('Reservas confirmadas');
    expect(byTestId(fixture, 'group-when')).toBe(
      'lunes, 8 de junio · 07:00 – 08:00',
    );
    expect(rows(fixture)).toEqual([
      { ok: true, text: 'Court 1 1 crédito' },
      { ok: true, text: 'Court 3 14,00 € con tarjeta' },
    ]);
    expect(byTestId(fixture, 'group-paid')).toBe(
      'Pagado: 1 crédito + 14,00 € con tarjeta',
    );
  });

  it('a partial result says how many were booked, and why the others were not', () => {
    const fixture = render(
      {
        results: [
          { courtId: 1, booking: booked(1, 1, 0), reason: null },
          { courtId: 2, booking: null, reason: 'Pista ocupada' },
          { courtId: 3, booking: null, reason: 'No se ha intentado' },
        ],
        booked: [booked(1, 1, 0)],
        creditsUsed: 1,
        amountCharged: 0,
        paymentStatus: null,
        error: 'Ese turno ya no está libre en esa pista. Vuelve a buscar.',
      },
      [courtFixture({ id: 2, name: 'Pista Central' })],
    );

    expect(byTestId(fixture, 'group-title')).toBe('Reservadas 1 de 3 pistas');
    expect(rows(fixture)).toEqual([
      { ok: true, text: 'Court 1 1 crédito' },
      { ok: false, text: 'Pista Central Pista ocupada' },
      { ok: false, text: 'Pista 3 No se ha intentado' },
    ]);
    expect(byTestId(fixture, 'group-paid')).toBe('Pagado: 1 crédito');
  });

  it('"Ver mis reservas" closes asking for the bookings list; "Cerrar" just closes', () => {
    const fixture = render({
      results: [{ courtId: 1, booking: booked(1, 1, 0), reason: null }],
      booked: [booked(1, 1, 0)],
      creditsUsed: 1,
      amountCharged: 0,
      paymentStatus: null,
      error: null,
    });

    (
      fixture.nativeElement.querySelector(
        '[data-testid="my-bookings"]',
      ) as HTMLElement
    ).click();
    expect(dismiss).toHaveBeenCalledWith(null, 'my-bookings');

    (
      fixture.nativeElement.querySelector(
        '[data-testid="close-result"]',
      ) as HTMLElement
    ).click();
    expect(dismiss).toHaveBeenCalledWith(null, 'close');
  });
});
