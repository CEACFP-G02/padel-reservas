import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController, provideIonicAngular } from '@ionic/angular';

import { BookingRefund } from '../../../shared/models';
import { textOf } from '../../../testing/text';
import { BookingCancelledModalComponent } from './booking-cancelled.modal';

describe('BookingCancelledModalComponent', () => {
  let dismiss: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<BookingCancelledModalComponent>;

  function render(refund: BookingRefund | null): HTMLElement {
    dismiss = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [BookingCancelledModalComponent],
      providers: [provideIonicAngular(), { provide: ModalController, useValue: { dismiss } }],
    });
    fixture = TestBed.createComponent(BookingCancelledModalComponent);
    fixture.componentRef.setInput('refund', refund);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const at = '2026-06-07T08:00:00Z';
  const line = (element: HTMLElement) => textOf(element.querySelector('[data-testid="refund-line"]'));

  it('shows a green check and "Reserva cancelada"', () => {
    const element = render(null);

    expect(element.querySelector('svg.mark.success[data-testid="check"]')).not.toBeNull();
    expect(textOf(element.querySelector('[data-testid="title"]'))).toBe('Reserva cancelada');
  });

  it('tells the credits given back', () => {
    expect(line(render({ credits: 1, amount: 0, reference: null, refundedAt: at }))).toBe('Te hemos devuelto 1 crédito');
  });

  it('tells the money refunded to the card', () => {
    expect(line(render({ credits: 0, amount: 14, reference: 're_mock_1', refundedAt: at }))).toBe(
      'Te hemos devuelto 14,00 € a tu tarjeta',
    );
  });

  it('tells both credits and money', () => {
    expect(line(render({ credits: 1, amount: 14, reference: 're_mock_1', refundedAt: at }))).toBe(
      'Te hemos devuelto 1 crédito y 14,00 € a tu tarjeta',
    );
  });

  it('says there was nothing to give back without a refund', () => {
    expect(line(render(null))).toBe('No había importe que devolver.');
  });

  it('closes with Aceptar', () => {
    const element = render(null);

    (element.querySelector('[data-testid="accept"]') as HTMLElement).click();

    expect(textOf(element.querySelector('[data-testid="accept"]'))).toBe('Aceptar');
    expect(dismiss).toHaveBeenCalled();
  });
});
