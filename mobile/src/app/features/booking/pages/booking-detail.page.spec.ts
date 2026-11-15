import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AlertController, ModalController, provideIonicAngular, ToastController } from '@ionic/angular';

import { Booking, BookingStatus } from '../../../shared/models';
import { bookingFixture } from '../../../testing/fixtures';
import { textOf } from '../../../testing/text';
import { BookingFacade } from '../booking.facade';
import { BookingCancelledModalComponent } from '../cancelled/booking-cancelled.modal';
import { BookingDetailPage } from './booking-detail.page';

describe('BookingDetailPage', () => {
  const booking = bookingFixture({
    date: '2026-06-09',
    courtName: 'Pista 3',
    totalPrice: 34,
    slots: [
      { start: '18:00', end: '19:00', price: 16 },
      { start: '19:00', end: '20:00', price: 18 },
    ],
  });

  let facade: {
    selected: ReturnType<typeof signal<Booking | null>>;
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    getBooking: ReturnType<typeof vi.fn>;
    getMyBookings: ReturnType<typeof vi.fn>;
    cancelBooking: ReturnType<typeof vi.fn>;
  };
  let alertCreate: ReturnType<typeof vi.fn>;
  let toastCreate: ReturnType<typeof vi.fn>;
  let modalCreate: ReturnType<typeof vi.fn>;
  let modalDismissed: () => void;
  let fixture: ComponentFixture<BookingDetailPage>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 8, 12, 0));
    facade = {
      selected: signal<Booking | null>(booking),
      loading: signal(false),
      error: signal<string | null>(null),
      getBooking: vi.fn().mockResolvedValue(undefined),
      getMyBookings: vi.fn().mockResolvedValue(undefined),
      cancelBooking: vi.fn().mockResolvedValue(true),
    };
    alertCreate = vi.fn();
    toastCreate = vi.fn().mockResolvedValue({ present: vi.fn() });
    const dismissed = new Promise<void>((resolve) => (modalDismissed = resolve));
    modalCreate = vi.fn().mockResolvedValue({ present: vi.fn(), onDidDismiss: () => dismissed.then(() => ({})) });
  });

  afterEach(() => vi.useRealTimers());

  function render() {
    TestBed.configureTestingModule({
      imports: [BookingDetailPage],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        { provide: BookingFacade, useValue: facade },
        { provide: AlertController, useValue: { create: alertCreate } },
        { provide: ToastController, useValue: { create: toastCreate } },
        { provide: ModalController, useValue: { create: modalCreate } },
      ],
    });
    fixture = TestBed.createComponent(BookingDetailPage);
    fixture.componentRef.setInput('id', '5001');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function alertDismissesWith(role: string): void {
    alertCreate.mockResolvedValue({ present: vi.fn(), onDidDismiss: vi.fn().mockResolvedValue({ role }) });
  }

  const cancelButton = (element: HTMLElement) => element.querySelector('[data-testid="cancel"]') as HTMLElement | null;
  const text = textOf;

  it('loads the booking of the route id', () => {
    render();

    expect(facade.getBooking).toHaveBeenCalledWith(5001);
  });

  it('shows court, date, time, slot prices, total and status', () => {
    const element = render();

    expect(text(element)).toContain('Pista 3');
    expect(text(element)).toContain('martes, 9 de junio');
    expect(text(element)).toContain('18:00 – 19:00 16,00 €');
    expect(text(element)).toContain('19:00 – 20:00 18,00 €');
    expect(text(element)).toContain('Total 34,00 €');
    expect(text(element)).toContain('Confirmada');
  });

  it('shows a "Reembolso" block with credits, amount and date when the booking was refunded', () => {
    facade.selected.set({
      ...booking,
      status: BookingStatus.CANCELLED,
      refund: { credits: 1, amount: 18, reference: 're_mock_1', refundedAt: '2026-06-07T08:00:00Z' },
    });
    const element = render();
    const block = element.querySelector('[data-testid="refund"]');

    expect(text(block)).toContain('Reembolso');
    expect(text(block)).toContain('Créditos devueltos 1');
    expect(text(block)).toContain('Importe devuelto 18,00 €');
    expect(text(block)).toContain('Fecha 7 jun 2026');
  });

  it('has no "Reembolso" block without a refund', () => {
    const element = render();

    expect(element.querySelector('[data-testid="refund"]')).toBeNull();
  });

  it('shows the load error', () => {
    facade.selected.set(null);
    facade.error.set('No se encontró la reserva.');
    const element = render();

    expect(text(element)).toContain('No se encontró la reserva.');
  });

  it('offers cancelling only an upcoming CONFIRMED booking', () => {
    facade.selected.set({ ...booking, status: BookingStatus.CANCELLED });
    let element = render();
    expect(cancelButton(element)).toBeNull();

    facade.selected.set({ ...booking, date: '2026-06-07' });
    fixture.detectChanges();
    element = fixture.nativeElement;
    expect(cancelButton(element)).toBeNull();
  });

  describe('cancel flow', () => {
    it('cancels after confirming, shows the cancelled modal, then refreshes the list and goes back to it', async () => {
      alertDismissesWith('confirm');
      const refund = { credits: 1, amount: 14, reference: 're_mock_1', refundedAt: '2026-06-07T08:00:00Z' };
      facade.cancelBooking.mockImplementation(async () => {
        facade.selected.set({ ...booking, status: BookingStatus.CANCELLED, refund });
        return true;
      });
      const element = render();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      cancelButton(element)?.click();
      await vi.waitFor(() => expect(modalCreate).toHaveBeenCalled());
      expect(modalCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          component: BookingCancelledModalComponent,
          componentProps: { refund },
          cssClass: 'booking-cancelled-modal',
        }),
      );
      expect(navigate).not.toHaveBeenCalled();
      modalDismissed();
      await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/tabs/bookings'));

      expect(alertCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          header: '¿Cancelar la reserva?',
          message: expect.stringContaining('24 horas'),
        }),
      );
      expect(facade.cancelBooking).toHaveBeenCalledWith(5001);
      expect(toastCreate).not.toHaveBeenCalled();
      expect(facade.getMyBookings).toHaveBeenCalledWith({ size: 100 });
      expect(navigate).toHaveBeenCalledWith('/tabs/bookings');
    });

    it('tells there was nothing to give back when the response has no refund', async () => {
      alertDismissesWith('confirm');
      facade.cancelBooking.mockImplementation(async () => {
        facade.selected.set({ ...booking, status: BookingStatus.CANCELLED });
        return true;
      });
      const element = render();
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      cancelButton(element)?.click();
      await vi.waitFor(() => expect(modalCreate).toHaveBeenCalled());

      expect(modalCreate).toHaveBeenCalledWith(expect.objectContaining({ componentProps: { refund: null } }));
      modalDismissed();
    });

    it('does nothing when the confirmation is dismissed', async () => {
      alertDismissesWith('cancel');
      const element = render();

      cancelButton(element)?.click();
      await fixture.whenStable();

      expect(facade.cancelBooking).not.toHaveBeenCalled();
    });

    it('shows the Spanish message when it is too late to cancel (409) and stays on the booking', async () => {
      alertDismissesWith('confirm');
      facade.cancelBooking.mockImplementation(async () => {
        facade.error.set('Ya no puedes cancelar esta reserva: solo se puede cancelar hasta 24 horas antes de que empiece.');
        return false;
      });
      const element = render();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

      cancelButton(element)?.click();
      await fixture.whenStable();

      expect(toastCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Ya no puedes cancelar esta reserva: solo se puede cancelar hasta 24 horas antes de que empiece.',
          color: 'danger',
        }),
      );
      expect(navigate).not.toHaveBeenCalled();
      expect(facade.getMyBookings).not.toHaveBeenCalled();
    });
  });
});
