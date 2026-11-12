import { Component, computed, input, output } from '@angular/core';

import { DayOfWeek } from '../../../shared/models';
import { DAY_LABELS } from '../../schedule/schedule-labels';
import {
  DayRange,
  SCALE_END_HOUR,
  SCALE_START_HOUR,
  describeRanges,
  formatRanges,
  toBarSegments,
} from '../schedule-matrix.utils';

/** One day of one court: a mini time bar on the 07–23 scale and its caption. Clicking it emits its button. */
@Component({
  selector: 'app-schedule-cell',
  template: `
    <button
      #cell
      type="button"
      class="cell"
      [class.missing]="missing()"
      [attr.aria-label]="label()"
      (click)="pick.emit(cell)"
    >
      <span class="day">{{ dayLabel() }}</span>
      <span class="track">
        @for (segment of segments(); track $index) {
          <span
            class="segment"
            data-testid="segment"
            [style.left.%]="segment.left"
            [style.width.%]="segment.width"
          ></span>
        }
      </span>
      <span class="caption" data-testid="caption">{{ caption() }}</span>
    </button>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .cell {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
      padding: 10px 8px;
      border: 1px solid transparent;
      border-radius: var(--app-radius-sm);
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition:
        border-color 120ms ease,
        background-color 120ms ease;
    }
    .cell:hover,
    .cell:focus-visible {
      border-color: color-mix(in srgb, var(--mat-sys-primary) 45%, transparent);
      background: color-mix(in srgb, var(--mat-sys-primary) 5%, transparent);
      outline: none;
    }
    .cell:focus-visible {
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--mat-sys-primary) 35%, transparent);
    }
    .day {
      display: none;
      font: var(--mat-sys-label-large);
      font-weight: 600;
    }
    .track {
      position: relative;
      display: block;
      height: 14px;
      border-radius: 7px;
      background: var(--mat-sys-surface-container-high);
      overflow: hidden;
    }
    .segment {
      position: absolute;
      top: 0;
      bottom: 0;
      border-radius: 7px;
      background: var(--mat-sys-primary);
    }
    .missing .track {
      background: var(--app-accent-soft);
      border: 1px dashed var(--app-accent);
      box-sizing: border-box;
    }
    .caption {
      min-height: 1.2em;
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .missing .caption {
      color: var(--app-on-accent-soft);
      font-weight: 600;
    }

    /* Narrow screens: the court is a card and each day a row (label · bar · caption). */
    @media (max-width: 1099.98px) {
      .cell {
        display: grid;
        grid-template-columns: 88px 1fr minmax(96px, auto);
        align-items: center;
        gap: 12px;
      }
      .day {
        display: block;
      }
    }
  `,
})
export class ScheduleCell {
  readonly courtName = input.required<string>();
  readonly day = input.required<DayOfWeek>();
  readonly ranges = input.required<DayRange[]>();
  readonly missing = input(false);
  /** In a court without schedule, the cell that invites to create it. */
  readonly showCreate = input(false);
  readonly pick = output<HTMLElement>();

  protected readonly dayLabel = computed(() => DAY_LABELS[this.day()]);
  protected readonly segments = computed(() =>
    toBarSegments(this.ranges(), SCALE_START_HOUR, SCALE_END_HOUR),
  );
  protected readonly caption = computed(() => {
    if (this.missing()) {
      return this.showCreate() ? 'Sin horario · Crear' : '';
    }
    return formatRanges(this.ranges());
  });
  protected readonly label = computed(() => {
    const where = `${this.courtName()}, ${this.dayLabel().toLowerCase()}`;
    return this.missing()
      ? `${where}, sin horario. Crear horario`
      : `${where}, ${describeRanges(this.ranges())}`;
  });
}
