import { Component, computed, input, output } from '@angular/core';

import { CourtSlotState, CourtSlotStatus } from '../../../shared/models';

export const STATUS_LABELS: Record<CourtSlotStatus, string> = {
  BOOKED: 'Ocupado',
  FREE: 'Libre',
  BLOCKED: 'Bloqueado',
  CLOSED: 'Cerrado',
};

/** A court's state in a slot; a free court of a bookable slot is a button to book it. */
@Component({
  selector: 'app-court-status-chip',
  template: `
    @if (canBook()) {
      <button
        type="button"
        class="chip"
        [class]="css()"
        [attr.aria-label]="'Reservar ' + court().name"
        (click)="pick.emit(court())"
      >
        {{ court().name }} · {{ label() }}
      </button>
    } @else {
      <span class="chip" [class]="css()">{{ court().name }} · {{ label() }}</span>
    }
  `,
  styles: `
    .chip {
      display: inline-flex;
      align-items: center;
      padding: 4px 12px;
      border: 1px solid transparent;
      border-radius: 999px;
      font: var(--mat-sys-label-large);
      font-weight: 600;
      background: none;
      white-space: nowrap;
    }
    .booked {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .free {
      border-color: var(--mat-sys-primary);
      color: var(--mat-sys-primary);
    }
    button.free {
      cursor: pointer;
      transition: background-color 120ms ease;
    }
    button.free:hover,
    button.free:focus-visible {
      background: color-mix(in srgb, var(--mat-sys-primary) 10%, transparent);
      outline: none;
    }
    .blocked {
      background: var(--app-accent-soft);
      border: 1px dashed var(--app-accent);
      color: var(--app-on-accent-soft);
    }
    .closed {
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class CourtStatusChip {
  readonly court = input.required<CourtSlotState>();
  /** The slot can still be booked (today or later, not started). */
  readonly bookable = input(false);
  readonly pick = output<CourtSlotState>();

  protected readonly label = computed(() => STATUS_LABELS[this.court().status]);
  protected readonly css = computed(() => `chip ${this.court().status.toLowerCase()}`);
  protected readonly canBook = computed(() => this.bookable() && this.court().status === 'FREE');
}
