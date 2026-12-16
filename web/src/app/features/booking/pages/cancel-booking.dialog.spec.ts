import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { BookingStatus } from '../../../shared/models';
import { bookingFixture } from '../../../testing/fixtures';
import { BookingError, BookingFacade } from '../booking.facade';
import { CancelBookingDialog } from './cancel-booking.dialog';

describe('CancelBookingDialog', () => {
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let facade: { cancelBooking: ReturnType<typeof vi.fn>; selected: ReturnType<typeof signal> };

  function render() {
    dialogRef = { close: vi.fn() };
    facade = { cancelBooking: vi.fn().mockResolvedValue(undefined), selected: signal(null) };
    TestBed.configureTestingModule({
      imports: [CancelBookingDialog],
      providers: [
        provideSpanishLocale(),
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: bookingFixture },
        { provide: BookingFacade, useValue: facade },
      ],
    });
    const fixture = TestBed.createComponent(CancelBookingDialog);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const confirm = () => element.querySelector('[data-testid="confirm"]') as HTMLButtonElement;
    return { fixture, element, confirm };
  }

  it('summarises the booking it cancels', () => {
    const { element } = render();

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Cancelar reserva #5001');
    const summary = element.querySelector('[data-testid="summary"]')?.textContent ?? '';
    expect(summary).toContain('Demo Client');
    expect(summary).toContain('Court 3');
    expect(summary).toContain('lunes, 8 de junio de 2026');
    expect(summary).toContain('07:00–08:00');
  });

  it('cancels the booking and closes with the cancelled booking of the response', async () => {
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
    const { fixture, confirm } = render();
    facade.cancelBooking.mockResolvedValue(cancelled);

    confirm().click();
    await fixture.whenStable();

    expect(facade.cancelBooking).toHaveBeenCalledWith(5001);
    expect(dialogRef.close).toHaveBeenCalledWith(cancelled);
  });

  it('stays open showing why it failed (409/400) and lets the caller know', async () => {
    const { fixture, element, confirm } = render();
    facade.cancelBooking.mockRejectedValue(
      new BookingError('La reserva ya no está confirmada; no se puede cancelar.'),
    );

    confirm().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'La reserva ya no está confirmada; no se puede cancelar.',
    );
    expect(fixture.componentInstance.failed()).toBe(true);
  });

  it('disables the confirm button while cancelling', async () => {
    const { fixture, confirm } = render();
    let resolve!: () => void;
    facade.cancelBooking.mockReturnValue(new Promise<void>((r) => (resolve = r)));

    confirm().click();
    fixture.detectChanges();
    expect(confirm().disabled).toBe(true);

    resolve();
    await fixture.whenStable();
  });

  it('closes empty on Volver', () => {
    const { element } = render();

    (element.querySelector('[data-testid="back"]') as HTMLButtonElement).click();

    expect(dialogRef.close).toHaveBeenCalledWith();
    expect(facade.cancelBooking).not.toHaveBeenCalled();
  });
});
