import { TestBed } from '@angular/core/testing';

import { BookingStatus } from '../../../shared/models';
import { BookingStatusChip } from './booking-status-chip';

describe('BookingStatusChip', () => {
  function render(status: BookingStatus, refunded = false): HTMLElement {
    const fixture = TestBed.createComponent(BookingStatusChip);
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('refunded', refunded);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('[data-testid="status-chip"]')!;
  }

  it.each([
    [BookingStatus.CONFIRMED, 'Confirmada', 'confirmed'],
    [BookingStatus.COMPLETED, 'Completada', 'completed'],
    [BookingStatus.CANCELLED, 'Cancelada', 'cancelled'],
  ])('shows %s in Spanish with its colour', (status, label, tone) => {
    const chip = render(status);

    expect(chip.textContent?.trim()).toBe(label);
    expect(chip.classList).toContain('status');
    expect(chip.classList).toContain(tone);
  });

  it('a refunded cancelled booking reads "Cancelada · reembolsada"', () => {
    const chip = render(BookingStatus.CANCELLED, true);

    expect(chip.textContent?.trim()).toBe('Cancelada · reembolsada');
    expect(chip.classList).toContain('cancelled');
    expect(chip.classList).toContain('refunded');
  });
});
