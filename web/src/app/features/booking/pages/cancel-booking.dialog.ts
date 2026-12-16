import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

import { Booking } from '../../../shared/models';
import { bookingTimeRange } from '../booking-labels';
import { BookingError, BookingFacade } from '../booking.facade';

/**
 * Owner confirms cancelling a booking (any time; only CONFIRMED ones). Closes with the cancelled booking of the
 * response (with its `refund`) once cancelled;
 * on 409/400 it stays open showing the reason, and {@link failed} tells the caller the booking may be stale.
 */
@Component({
  selector: 'app-cancel-booking-dialog',
  imports: [MatDialogModule, MatButtonModule, DatePipe],
  template: `
    <h2 mat-dialog-title>Cancelar reserva #{{ booking.id }}</h2>
    <mat-dialog-content>
      <p class="summary" data-testid="summary">
        {{ booking.userName }} · {{ booking.courtName }}<br />
        {{ booking.date | date: 'fullDate' }} · {{ range }}
      </p>
      <p class="muted">Los turnos quedarán libres. Esta acción no se puede deshacer.</p>
      @if (error(); as error) {
        <p class="error" role="alert">{{ error }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" data-testid="back" (click)="dialogRef.close()">Volver</button>
      <button
        matButton="filled"
        type="button"
        class="danger"
        data-testid="confirm"
        [disabled]="busy()"
        (click)="confirm()"
      >
        Cancelar reserva
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .summary {
      margin: 0 0 var(--app-space-1);
      font: var(--mat-sys-body-large);
    }
    .summary::first-letter {
      text-transform: uppercase;
    }
    .danger:not(:disabled) {
      background: var(--mat-sys-error);
      color: var(--mat-sys-on-error);
    }
  `,
})
export class CancelBookingDialog {
  protected readonly dialogRef = inject(MatDialogRef<CancelBookingDialog, Booking>);
  protected readonly booking = inject<Booking>(MAT_DIALOG_DATA);
  private readonly facade = inject(BookingFacade);

  protected readonly range = bookingTimeRange(this.booking);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** A cancel was rejected, so the booking shown by the caller may be out of date. */
  readonly failed = signal(false);

  protected async confirm(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.dialogRef.close(await this.facade.cancelBooking(this.booking.id));
    } catch (error) {
      this.failed.set(true);
      this.error.set(
        error instanceof BookingError ? error.message : 'No se pudo cancelar la reserva.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
