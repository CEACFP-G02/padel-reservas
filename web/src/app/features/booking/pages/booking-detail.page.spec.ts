import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { Booking, BookingStatus, Client, Court } from '../../../shared/models';
import { bookingFixture, clientFixture, courtFixture } from '../../../testing/fixtures';
import { BookingDetailError, BookingFacade } from '../booking.facade';
import { BookingDetailPage } from './booking-detail.page';
import { CancelBookingDialog } from './cancel-booking.dialog';
import { RescheduleBookingDialog } from './reschedule-booking.dialog';

describe('BookingDetailPage', () => {
  const booking: Booking = {
    ...bookingFixture,
    totalPrice: 30,
    slots: [
      { start: '18:00', end: '19:00', price: 14 },
      { start: '19:00', end: '20:00', price: 16 },
    ],
  };

  let facade: {
    selected: WritableSignal<Booking | null>;
    selectedClient: WritableSignal<Client | null>;
    selectedCourt: WritableSignal<Court | null>;
    detailLoading: WritableSignal<boolean>;
    detailError: WritableSignal<BookingDetailError | null>;
    getBooking: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let snackBar: { open: ReturnType<typeof vi.fn> };

  function render(
    state: Partial<{
      selected: Booking | null;
      client: Client | null;
      court: Court | null;
      loading: boolean;
      error: BookingDetailError | null;
    }> = {},
  ) {
    facade = {
      selected: signal('selected' in state ? state.selected! : booking),
      selectedClient: signal('client' in state ? state.client! : clientFixture),
      selectedCourt: signal('court' in state ? state.court! : courtFixture),
      detailLoading: signal(state.loading ?? false),
      detailError: signal(state.error ?? null),
      getBooking: vi.fn().mockResolvedValue(undefined),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(undefined), componentInstance: {} })) };
    snackBar = { open: vi.fn() };
    TestBed.configureTestingModule({
      imports: [BookingDetailPage],
      providers: [
        provideRouter([]),
        provideSpanishLocale(),
        { provide: BookingFacade, useValue: facade },
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    const fixture = TestBed.createComponent(BookingDetailPage);
    fixture.componentRef.setInput('id', 5001);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const q = (id: string) => element.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    const text = (id: string) => q(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    return { fixture, element, q, text };
  }

  it('loads the booking of the route id', () => {
    render();
    expect(facade.getBooking).toHaveBeenCalledWith(5001);
  });

  it('shows the header: back to Reservas, the booking number and its status', () => {
    const { q, text } = render();

    expect(q('back')?.getAttribute('href')).toBe('/bookings');
    expect(text('title')).toBe('Reserva #5001');
    expect(text('status-chip')).toBe('Confirmada');
    expect(q('status-chip')?.classList).toContain('confirmed');
  });

  it('shows the client card with a link, email and phone', () => {
    const { q, text } = render();

    const link = q('booking-client') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('Demo Client');
    expect(link.getAttribute('href')).toBe('/clients/42');
    expect(text('client-email')).toBe('demo@padel.test');
    expect(text('client-phone')).toBe('600000000');
  });

  it('leaves out the phone when the client has none, and email when the client cannot be read', () => {
    const { q } = render({ client: { ...clientFixture, phone: null } });
    expect(q('client-phone')).toBeNull();
    expect(q('client-email')).not.toBeNull();

    TestBed.resetTestingModule();
    const unread = render({ client: null });
    expect(unread.q('booking-client')?.textContent?.trim()).toBe('Demo Client');
    expect(unread.q('client-email')).toBeNull();
  });

  it('shows the court, its kind, the long Spanish date and one line per slot', () => {
    const { element, text } = render();

    expect(text('court-name')).toBe('Court 3');
    expect(text('court-kind')).toBe('Cristal · Cubierta');
    expect(text('date')).toBe('lunes, 8 de junio de 2026');
    const slots = Array.from(element.querySelectorAll('[data-testid="slot"]')).map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(slots).toEqual(['18:00–19:00 · 14,00 €', '19:00–20:00 · 16,00 €']);
  });

  it('shows an outdoor court, and no kind when the court cannot be read', () => {
    const { text } = render({
      court: { ...courtFixture, type: 'WALL' as Court['type'], indoor: false },
    });
    expect(text('court-kind')).toBe('Muro · Exterior');

    TestBed.resetTestingModule();
    const unread = render({ court: null });
    expect(unread.text('court-name')).toBe('Court 3');
    expect(unread.q('court-kind')).toBeNull();
  });

  it('shows the payment card: total and creation time, no cancellation for a live booking', () => {
    const { q, text } = render();

    expect(text('total')).toBe('30,00 €');
    expect(text('created-at')).toContain('30 de mayo de 2026');
    expect(q('cancelled-note')).toBeNull();
  });

  it.each([
    [BookingStatus.CANCELLED, 'Cancelada', 'cancelled'],
    [BookingStatus.COMPLETED, 'Completada', 'completed'],
  ])('a %s booking has its chip and no actions', (status, label, tone) => {
    const { q, text } = render({ selected: { ...booking, status } });

    expect(text('status-chip')).toBe(label);
    expect(q('status-chip')?.classList).toContain(tone);
    expect(q('cancel')).toBeNull();
    expect(q('reschedule')).toBeNull();
  });

  it('a refunded booking shows the refund in the payment card and a refunded chip', () => {
    const { q, text } = render({
      selected: {
        ...booking,
        status: BookingStatus.CANCELLED,
        refund: {
          credits: 1,
          amount: 14,
          reference: 're_mock_1',
          refundedAt: '2026-06-07T08:00:00Z',
        },
      },
    });

    expect(text('refund')).toContain('Reembolso');
    expect(text('refund-credits')).toBe('1');
    expect(text('refund-amount')).toBe('14,00 €');
    expect(text('refund-reference')).toBe('re_mock_1');
    expect(text('refunded-at')).toContain('7 de junio de 2026');
    expect(text('status-chip')).toBe('Cancelada · reembolsada');
    expect(q('status-chip')?.classList).toContain('refunded');
  });

  it('a refund without money shows no reference', () => {
    const { text } = render({
      selected: {
        ...booking,
        status: BookingStatus.CANCELLED,
        refund: { credits: 2, amount: 0, reference: null, refundedAt: '2026-06-07T08:00:00Z' },
      },
    });

    expect(text('refund-reference')).toBe('—');
  });

  it('has no refund section without a refund', () => {
    const { q } = render({ selected: { ...booking, status: BookingStatus.CANCELLED } });

    expect(q('refund')).toBeNull();
    expect(q('status-chip')?.classList).not.toContain('refunded');
  });

  it('a cancelled booking says so in the payment card', () => {
    const { text } = render({ selected: { ...booking, status: BookingStatus.CANCELLED } });

    expect(text('cancelled-note')).toBe('Reserva cancelada: sus turnos vuelven a estar libres.');
  });

  it('cancels after confirming in the dialog and tells the refund of the response, with no extra GET', () => {
    const { q } = render();
    const cancelled = {
      ...booking,
      status: BookingStatus.CANCELLED,
      refund: {
        credits: 1,
        amount: 14,
        reference: 're_mock_1',
        refundedAt: '2026-06-07T08:00:00Z',
      },
    };
    dialog.open.mockReturnValue({ afterClosed: () => of(cancelled), componentInstance: {} });
    facade.getBooking.mockClear();

    q('cancel')!.click();

    expect(dialog.open).toHaveBeenCalledWith(CancelBookingDialog, { data: booking });
    expect(snackBar.open).toHaveBeenCalledWith(
      'Reserva cancelada · devueltos 1 crédito y 14,00\u00a0€',
      'OK',
      { duration: 4000 },
    );
    expect(facade.getBooking).not.toHaveBeenCalled();
  });

  it('says just "Reserva cancelada" when the response has no refund', () => {
    const { q } = render();
    dialog.open.mockReturnValue({
      afterClosed: () => of({ ...booking, status: BookingStatus.CANCELLED }),
      componentInstance: {},
    });

    q('cancel')!.click();

    expect(snackBar.open).toHaveBeenCalledWith('Reserva cancelada', 'OK', { duration: 4000 });
  });

  it('refreshes without a message when the cancel failed and the dialog was dismissed', () => {
    const { q } = render();
    dialog.open.mockReturnValue({
      afterClosed: () => of(undefined),
      componentInstance: { failed: () => true },
    });
    facade.getBooking.mockClear();

    q('cancel')!.click();

    expect(snackBar.open).not.toHaveBeenCalled();
    expect(facade.getBooking).toHaveBeenCalledWith(5001);
  });

  it('does nothing when the cancel dialog is dismissed', () => {
    const { q } = render();
    dialog.open.mockReturnValue({
      afterClosed: () => of(undefined),
      componentInstance: { failed: () => false },
    });
    facade.getBooking.mockClear();

    q('cancel')!.click();

    expect(snackBar.open).not.toHaveBeenCalled();
    expect(facade.getBooking).not.toHaveBeenCalled();
  });

  it('reschedules through its dialog and tells', () => {
    const { q } = render();
    dialog.open.mockReturnValue({ afterClosed: () => of(booking), componentInstance: {} });

    q('reschedule')!.click();

    expect(dialog.open).toHaveBeenCalledWith(RescheduleBookingDialog, { data: booking });
    expect(snackBar.open).toHaveBeenCalledWith('Reserva reprogramada.', 'OK', { duration: 4000 });
  });

  it('shows a skeleton while loading', () => {
    const { element, q } = render({ selected: null, loading: true });

    expect(element.querySelectorAll('[data-testid="skeleton"]').length).toBeGreaterThan(0);
    expect(q('title')).toBeNull();
  });

  it('shows "Reserva no encontrada" with a way back on a 404', () => {
    const { q, text } = render({ selected: null, error: 'not-found' });

    expect(text('not-found')).toContain('Reserva no encontrada');
    expect(q('not-found-back')?.getAttribute('href')).toBe('/bookings');
  });

  it('shows a generic error with Reintentar', () => {
    const { q, text } = render({ selected: null, error: 'failed' });
    facade.getBooking.mockClear();

    expect(text('load-error')).toContain('No se pudo cargar la reserva.');
    q('retry')!.click();
    expect(facade.getBooking).toHaveBeenCalledWith(5001);
  });
});
