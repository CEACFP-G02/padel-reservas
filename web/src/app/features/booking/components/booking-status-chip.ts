import { Component, computed, input } from '@angular/core';

import { BookingStatus } from '../../../shared/models';
import { BOOKING_STATUS_LABELS } from '../booking-labels';

/** Status pill of a booking: confirmed teal, completed grey, cancelled amber (refunded: "Cancelada · reembolsada"). */
@Component({
  selector: 'app-booking-status-chip',
  template: `<span data-testid="status-chip" [class]="'status ' + tone()">{{ label() }}</span>`,
  styles: `
    .status.confirmed {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    .status.completed {
      background: var(--app-neutral-soft);
      color: var(--mat-sys-on-surface-variant);
    }
    .status.cancelled {
      background: var(--app-warn-soft);
      color: var(--app-warn);
    }
  `,
})
export class BookingStatusChip {
  readonly status = input.required<BookingStatus>();
  /** The cancellation refunded something. */
  readonly refunded = input(false);
  private readonly showRefund = computed(
    () => this.refunded() && this.status() === BookingStatus.CANCELLED,
  );
  protected readonly label = computed(
    () => BOOKING_STATUS_LABELS[this.status()] + (this.showRefund() ? ' · reembolsada' : ''),
  );
  protected readonly tone = computed(
    () => this.status().toLowerCase() + (this.showRefund() ? ' refunded' : ''),
  );
}
