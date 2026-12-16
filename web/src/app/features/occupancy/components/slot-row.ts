import { Component, computed, input, output } from '@angular/core';

import { CourtSlotState, SlotOccupancy } from '../../../shared/models';
import { CourtStatusChip } from './court-status-chip';

/**
 * One slot of the day: time, a bar whose full width is the open courts (teal = booked, grey = free, plus a thin
 * amber-dashed mark per blocked court) and booked / open. Expands to every court's state.
 */
@Component({
  selector: 'app-slot-row',
  imports: [CourtStatusChip],
  template: `
    <button
      type="button"
      class="header"
      data-testid="row-header"
      [attr.aria-expanded]="expanded()"
      [attr.aria-label]="label()"
      (click)="toggle.emit()"
    >
      <span class="time" data-testid="time">{{ slot().start }}–{{ slot().end }}</span>
      <span class="bar">
        <span class="track">
          <span class="segment booked" [style.width.%]="bookedShare()"></span>
          <span class="segment free" [style.width.%]="100 - bookedShare()"></span>
        </span>
        @if (blocked() > 0) {
          <span
            class="blocked-mark"
            [attr.data-count]="blocked()"
            [attr.title]="blocked() + (blocked() === 1 ? ' pista bloqueada' : ' pistas bloqueadas')"
            [style.width.px]="4 + blocked() * 6"
          ></span>
        }
      </span>
      <span class="count" data-testid="count"
        >{{ slot().bookedCourts }} / {{ slot().openCourts }}</span
      >
      <span class="chevron" aria-hidden="true">⌄</span>
    </button>
    <div
      class="detail"
      data-testid="detail"
      [class.open]="expanded()"
      [attr.inert]="expanded() ? null : ''"
    >
      <div class="inner">
        <div class="chips">
          @for (court of slot().courts; track court.courtId) {
            <app-court-status-chip
              [court]="court"
              [bookable]="bookable()"
              (pick)="book.emit($event)"
            />
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    :host(:last-child) {
      border-bottom: 0;
    }
    .header {
      display: grid;
      grid-template-columns: 104px 1fr 56px 20px;
      align-items: center;
      gap: 16px;
      width: 100%;
      padding: 10px 16px;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition: background-color 120ms ease;
    }
    .header:hover,
    .header:focus-visible {
      background: var(--mat-sys-surface-container-low);
      outline: none;
    }
    .time {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .track {
      display: flex;
      flex: 1;
      height: 14px;
      border-radius: 7px;
      overflow: hidden;
      background: var(--mat-sys-surface-container-high);
    }
    .segment.booked {
      background: var(--mat-sys-primary);
    }
    .segment.free {
      background: var(--mat-sys-surface-container-high);
    }
    .blocked-mark {
      flex: none;
      height: 8px;
      border-radius: 4px;
      border: 1px dashed var(--app-accent);
      background: var(--app-accent-soft);
      box-sizing: border-box;
    }
    .count {
      text-align: right;
      font-variant-numeric: tabular-nums;
      color: var(--mat-sys-on-surface-variant);
    }
    .chevron {
      color: var(--mat-sys-on-surface-variant);
      transition: transform 200ms ease;
    }
    [aria-expanded='true'] .chevron {
      transform: rotate(180deg);
    }
    .detail {
      display: grid;
      grid-template-rows: 0fr;
      transition: grid-template-rows 220ms cubic-bezier(0.2, 0, 0, 1);
    }
    .detail.open {
      grid-template-rows: 1fr;
    }
    .inner {
      overflow: hidden;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 4px 16px 14px 136px;
    }
    @media (max-width: 599.98px) {
      .header {
        grid-template-columns: 88px 1fr 48px;
        gap: 10px;
      }
      .chevron {
        display: none;
      }
      .chips {
        padding-left: 16px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .detail,
      .chevron {
        transition: none;
      }
    }
  `,
})
export class SlotRow {
  readonly slot = input.required<SlotOccupancy>();
  readonly expanded = input(false);
  /** Free courts can be booked from the chips (the slot has not started). */
  readonly bookable = input(false);
  readonly toggle = output<void>();
  readonly book = output<CourtSlotState>();

  protected readonly bookedShare = computed(() => {
    const { openCourts, bookedCourts } = this.slot();
    return openCourts > 0 ? (bookedCourts / openCourts) * 100 : 0;
  });
  protected readonly blocked = computed(
    () => this.slot().courts.filter((c) => c.status === 'BLOCKED').length,
  );
  protected readonly label = computed(() => {
    const { start, end, bookedCourts, openCourts } = this.slot();
    return `${start}–${end}: ${bookedCourts} de ${openCourts} pistas ocupadas`;
  });
}
