import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { Booking, RescheduleSlot } from '../../../shared/models';
import { bookingFixture } from '../../../testing/fixtures';
import { BookingError, BookingFacade } from '../booking.facade';
import { RescheduleBookingDialog } from './reschedule-booking.dialog';

describe('RescheduleBookingDialog', () => {
  const slot = (start: string, end: string, available = true, current = false): RescheduleSlot => ({
    start,
    end,
    available,
    current,
  });
  const day: RescheduleSlot[] = [
    slot('07:00', '08:00', true, true),
    slot('08:00', '09:00'),
    slot('09:00', '10:00'),
    slot('10:00', '11:00', false),
    slot('11:00', '12:00'),
  ];
  const moved: Booking = {
    ...bookingFixture,
    slots: [{ start: '08:00', end: '09:00', price: 16 }],
  };

  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let facade: {
    rescheduleSlots: ReturnType<typeof vi.fn>;
    rescheduleBooking: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 1, 9, 0));
  });
  afterEach(() => vi.useRealTimers());

  async function render(slots: RescheduleSlot[] = day) {
    dialogRef = { close: vi.fn() };
    facade = {
      rescheduleSlots: vi.fn().mockResolvedValue(slots),
      rescheduleBooking: vi.fn().mockResolvedValue(moved),
    };
    TestBed.configureTestingModule({
      imports: [RescheduleBookingDialog],
      providers: [
        provideSpanishLocale(),
        provideNativeDateAdapter(),
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: bookingFixture },
        { provide: BookingFacade, useValue: facade },
      ],
    });
    const fixture = TestBed.createComponent(RescheduleBookingDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const q = (id: string) => element.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const slotButtons = () =>
      Array.from(element.querySelectorAll<HTMLButtonElement>('[data-testid="slot"]'));
    const pick = async (...starts: string[]) => {
      for (const start of starts) {
        slotButtons()
          .find((b) => b.textContent?.trim().startsWith(start))!
          .click();
      }
      fixture.detectChanges();
      await fixture.whenStable();
    };
    return { fixture, element, q, slotButtons, pick };
  }

  it("loads the booking day's slots of its court, its own ones selected", async () => {
    const { element, slotButtons, q } = await render();

    expect(facade.rescheduleSlots).toHaveBeenCalledWith(bookingFixture, '2026-06-08');
    expect(element.querySelector('h2')?.textContent).toContain('Reprogramar reserva #5001');
    expect(slotButtons().map((b) => b.textContent?.trim())).toEqual([
      '07:00–08:00',
      '08:00–09:00',
      '09:00–10:00',
      '10:00–11:00',
      '11:00–12:00',
    ]);
    expect(slotButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
    ]);
    expect(slotButtons()[3].disabled).toBe(true);
    // Nothing changed yet.
    expect(q('submit').disabled).toBe(true);
  });

  it('moves the booking to the picked consecutive slots and closes with it', async () => {
    const { fixture, q, pick } = await render();

    await pick('07:00', '09:00', '08:00');
    q('submit').click();
    await fixture.whenStable();

    expect(facade.rescheduleBooking).toHaveBeenCalledWith(5001, {
      date: '2026-06-08',
      slots: [
        { start: '08:00', end: '09:00' },
        { start: '09:00', end: '10:00' },
      ],
    });
    expect(dialogRef.close).toHaveBeenCalledWith(moved);
  });

  it('asks for consecutive slots', async () => {
    const { element, q, pick } = await render();

    await pick('09:00');

    expect(element.querySelector('[data-testid="hint"]')?.textContent?.trim()).toBe(
      'Elige turnos consecutivos.',
    );
    expect(q('submit').disabled).toBe(true);
  });

  it('changes day with the arrows, not before today', async () => {
    const { fixture, q, slotButtons } = await render([slot('18:00', '19:00')]);

    q('next-day').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(facade.rescheduleSlots).toHaveBeenLastCalledWith(bookingFixture, '2026-06-09');
    expect(slotButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false']);

    for (let i = 0; i < 8; i++) {
      q('prev-day').click();
      await fixture.whenStable();
      fixture.detectChanges();
    }
    expect(facade.rescheduleSlots).toHaveBeenLastCalledWith(bookingFixture, '2026-06-01');
    expect(q('prev-day').disabled).toBe(true);
  });

  it('stays open on a taken slot (409), showing why and reloading the day', async () => {
    const { fixture, element, q, pick } = await render();
    facade.rescheduleBooking.mockRejectedValue(
      new BookingError('Ese turno acaba de ocuparse en esta pista. Elige otro.', true),
    );

    await pick('07:00', '08:00');
    q('submit').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Ese turno acaba de ocuparse en esta pista. Elige otro.',
    );
    expect(facade.rescheduleSlots).toHaveBeenCalledTimes(2);
  });

  it('stays open showing inline why a paid booking cannot move to slots of another price (400)', async () => {
    const { fixture, element, q, pick } = await render();
    const message =
      'Los turnos nuevos cuestan 33,00 € y la reserva pagó 16,50 €: al reprogramar no se cobra ni se devuelve dinero. Elige turnos del mismo importe.';
    facade.rescheduleBooking.mockRejectedValue(new BookingError(message));

    await pick('07:00', '08:00');
    q('submit').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dialogRef.close).not.toHaveBeenCalled();
    const alert = element.querySelector('mat-dialog-content > [role="alert"]');
    expect(alert?.textContent?.trim()).toBe(message);
    expect(facade.rescheduleSlots).toHaveBeenCalledTimes(1);
  });

  it('says when the court is closed that day', async () => {
    const { element } = await render([]);

    expect(element.querySelector('[data-testid="no-slots"]')?.textContent?.trim()).toBe(
      'La pista no abre este día.',
    );
  });

  it('says when the day cannot be loaded', async () => {
    const { fixture, element } = await render();
    facade.rescheduleSlots.mockRejectedValue(
      new BookingError('No se pudieron cargar los turnos de la pista.'),
    );

    (element.querySelector('[data-testid="next-day"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'No se pudieron cargar los turnos de la pista.',
    );
  });

  it('closes empty on Cancelar', async () => {
    const { q } = await render();

    q('close').click();

    expect(dialogRef.close).toHaveBeenCalledWith();
  });
});
