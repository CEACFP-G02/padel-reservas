import { CurrencyPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

import { Court } from '../../../shared/models';
import { COURT_TYPE_LABELS } from '../../court/court-labels';
import {
  SCALE_END_HOUR,
  SCALE_START_HOUR,
  SHORT_DAY_LABELS,
  formatRanges,
  toBarSegments,
} from '../schedule-matrix.utils';
import { MatrixRow } from '../schedules.facade';

export interface ApplyCourtDialogData {
  /** The court whose configuration is copied (it has a schedule). */
  source: MatrixRow;
  /** Every other active court, which will be overwritten. */
  targets: Court[];
}

/**
 * Confirms copying one court's whole configuration (week, slot price and slot length) to every other court: shows
 * what is copied and which courts are overwritten. Closes with `true` only when confirmed.
 */
@Component({
  selector: 'app-apply-court-dialog',
  imports: [MatDialogModule, MatButtonModule, CurrencyPipe],
  template: `
    <h2 mat-dialog-title>Aplicar {{ data.source.court.name }} a todas las pistas</h2>
    <mat-dialog-content>
      <ul class="summary">
        @for (day of days; track day.day) {
          <li data-testid="summary-day">
            <span class="label">{{ shortDays[day.day] }}</span>
            <span class="track">
              @for (segment of day.segments; track $index) {
                <span
                  class="segment"
                  [style.left.%]="segment.left"
                  [style.width.%]="segment.width"
                ></span>
              }
            </span>
            <span class="caption">{{ day.caption }}</span>
          </li>
        }
      </ul>
      @if (data.source.schedule; as schedule) {
        <p class="price" data-testid="price">
          {{ schedule.price | currency: 'EUR' }}/turno · {{ schedule.slotMinutes }} min
        </p>
      }
      <p class="overwrite" data-testid="overwrite">
        Se sobrescribirán el horario, el precio y la duración de turno de:
      </p>
      <ul class="targets">
        @for (court of data.targets; track court.id) {
          <li data-testid="target">
            <strong>{{ court.name }}</strong> · {{ typeLabels[court.type] }}
          </li>
        }
      </ul>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" data-testid="cancel" (click)="dialogRef.close(false)">
        Cancelar
      </button>
      <button
        matButton="filled"
        type="button"
        data-testid="confirm"
        (click)="dialogRef.close(true)"
      >
        {{ confirmLabel }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content {
      min-width: min(440px, 80vw);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .summary li {
      display: grid;
      grid-template-columns: 40px 1fr 104px;
      align-items: center;
      gap: 12px;
      padding: 3px 0;
    }
    .label {
      font: var(--mat-sys-label-medium);
      font-weight: 600;
    }
    .track {
      position: relative;
      height: 10px;
      border-radius: 5px;
      background: var(--mat-sys-surface-container-high);
      overflow: hidden;
    }
    .segment {
      position: absolute;
      top: 0;
      bottom: 0;
      border-radius: 5px;
      background: var(--mat-sys-primary);
    }
    .caption {
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
    }
    .price {
      margin: 8px 0 0;
      font-weight: 600;
      color: var(--mat-sys-primary);
    }
    .overwrite {
      margin: 16px 0 6px;
    }
    .targets li {
      padding: 2px 0;
    }
    .targets strong {
      color: var(--mat-sys-primary);
    }
  `,
})
export class ApplyCourtDialog {
  protected readonly dialogRef = inject(MatDialogRef<ApplyCourtDialog, boolean>);
  protected readonly data = inject<ApplyCourtDialogData>(MAT_DIALOG_DATA);
  protected readonly shortDays = SHORT_DAY_LABELS;
  protected readonly typeLabels = COURT_TYPE_LABELS;

  protected readonly days = this.data.source.days.map(({ day, ranges }) => ({
    day,
    segments: toBarSegments(ranges, SCALE_START_HOUR, SCALE_END_HOUR),
    caption: formatRanges(ranges),
  }));

  protected readonly confirmLabel = `Aplicar a ${this.data.targets.length} ${this.data.targets.length === 1 ? 'pista' : 'pistas'}`;
}
