import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Booking, BookingFilters, BookingStatus, PageMeta } from '../../../shared/models';
import { bookingFixture } from '../../../testing/fixtures';
import { BookingFacade } from '../booking.facade';
import { BookingListPage } from './booking-list.page';
import { CancelBookingDialog } from './cancel-booking.dialog';
import { RescheduleBookingDialog } from './reschedule-booking.dialog';

describe('BookingListPage', () => {
  let facade: { listBookings: ReturnType<typeof vi.fn>; filters: ReturnType<typeof signal> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let snackBar: { open: ReturnType<typeof vi.fn> };

  function render(bookings: Booking[]) {
    facade = {
      listBookings: vi.fn().mockResolvedValue(undefined),
      filters: signal<BookingFilters>({ date: '2026-06-08' }),
    };
    dialog = { open: vi.fn() };
    snackBar = { open: vi.fn() };
    TestBed.configureTestingModule({
      imports: [BookingListPage],
      providers: [
        provideRouter([]),
        provideNativeDateAdapter(),
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snackBar },
        {
          provide: BookingFacade,
          useValue: {
            ...facade,
            bookings: signal(bookings),
            page: signal<PageMeta | null>(null),
            loading: signal(false),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BookingListPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      element.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
    return { fixture, element, button };
  }

  it('shows the client name, linking to the client', () => {
    const { element } = render([bookingFixture]);

    const link = element.querySelector('[data-testid="booking-client"]') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('Demo Client');
    expect(link.getAttribute('href')).toBe('/clients/42');
    expect(element.textContent).not.toContain('#42');
  });

  it('shows the status in Spanish', () => {
    const { element } = render([
      bookingFixture,
      { ...bookingFixture, id: 2, status: BookingStatus.CANCELLED },
    ]);

    const chips = Array.from(element.querySelectorAll('[data-testid="status-chip"]'));
    expect(chips.map((chip) => chip.textContent?.trim())).toEqual(['Confirmada', 'Cancelada']);
  });

  it('sends manual bookings to the occupancy page, where free slots are booked', () => {
    const { element } = render([]);

    const link = element.querySelector('[data-testid="manual-booking"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/availability');
    expect(link.textContent).toContain('Reserva manual');
  });

  it('reschedules through its dialog and tells', () => {
    const { button } = render([bookingFixture]);
    dialog.open.mockReturnValue({ afterClosed: () => of(bookingFixture) });

    button('Reprogramar').click();

    expect(dialog.open).toHaveBeenCalledWith(RescheduleBookingDialog, { data: bookingFixture });
    expect(snackBar.open).toHaveBeenCalledWith('Reserva reprogramada.', 'OK', { duration: 4000 });
  });

  it('cancels after confirming in the dialog and tells the refund of the response', () => {
    const { button } = render([bookingFixture]);
    const cancelled = {
      ...bookingFixture,
      status: BookingStatus.CANCELLED,
      refund: {
        credits: 1,
        amount: 14,
        reference: 're_mock_1',
        refundedAt: '2026-06-07T08:00:00Z',
      },
    };
    dialog.open.mockReturnValue({ afterClosed: () => of(cancelled), componentInstance: {} });
    facade.listBookings.mockClear();

    button('Cancelar').click();

    expect(dialog.open).toHaveBeenCalledWith(CancelBookingDialog, { data: bookingFixture });
    expect(snackBar.open).toHaveBeenCalledWith(
      'Reserva cancelada · devueltos 1 crédito y 14,00\u00a0€',
      'OK',
      { duration: 4000 },
    );
    expect(facade.listBookings).not.toHaveBeenCalled();
  });

  it('a refunded cancelled row tells the refund in the status tooltip', () => {
    const { fixture } = render([
      {
        ...bookingFixture,
        status: BookingStatus.CANCELLED,
        refund: {
          credits: 1,
          amount: 14,
          reference: 're_mock_1',
          refundedAt: '2026-06-07T08:00:00Z',
        },
      },
      { ...bookingFixture, id: 5002, status: BookingStatus.CANCELLED },
      { ...bookingFixture, id: 5003 },
    ]);
    const tips = fixture.debugElement
      .queryAll(By.css('[data-testid="status-tip"]'))
      .map((tip) => tip.injector.get(MatTooltip));

    expect(tips.map((tip) => tip.message)).toEqual([
      'Reembolsada: 1 crédito y 14,00\u00a0€',
      '',
      '',
    ]);
    expect(tips.map((tip) => tip.disabled)).toEqual([false, true, true]);
  });

  it('reloads the list when a cancel was rejected', () => {
    const { button } = render([bookingFixture]);
    dialog.open.mockReturnValue({
      afterClosed: () => of(undefined),
      componentInstance: { failed: () => true },
    });
    facade.listBookings.mockClear();

    button('Cancelar').click();

    expect(snackBar.open).not.toHaveBeenCalled();
    expect(facade.listBookings).toHaveBeenCalledWith({ date: '2026-06-08' });
  });

  it('disables both actions for a booking that is not confirmed', () => {
    const { button } = render([{ ...bookingFixture, status: BookingStatus.COMPLETED }]);

    expect(button('Reprogramar').disabled).toBe(true);
    expect(button('Cancelar').disabled).toBe(true);
  });
});
