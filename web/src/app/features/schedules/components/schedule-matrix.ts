import { CurrencyPipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import { DayOfWeek } from '../../../shared/models';
import { COURT_TYPE_LABELS } from '../../court/court-labels';
import { DAYS } from '../../schedule/schedule-labels';
import { SHORT_DAY_LABELS } from '../schedule-matrix.utils';
import { MatrixRow, NO_SOURCE_SCHEDULE } from '../schedules.facade';
import { ScheduleCell } from './schedule-cell';

/** A clicked cell: its court row, its day and the element to anchor the popover to. */
export interface CellPick {
  row: MatrixRow;
  day: DayOfWeek;
  anchor: HTMLElement;
}

/** The day whose cell invites to create a missing schedule. */
const MIDDLE_DAY: DayOfWeek = 'THURSDAY';

/**
 * Presentational week matrix: one row per court (rows = courts, columns = Monday…Sunday), each cell a mini bar on
 * the 07–23 scale. Emits clicked cells and week edits; on narrow screens each court becomes a card.
 */
@Component({
  selector: 'app-schedule-matrix',
  imports: [ScheduleCell, CurrencyPipe, MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <div class="matrix" role="table" aria-label="Horario semanal de las pistas">
      <div class="row head" role="row">
        <div class="court-col" role="columnheader" data-testid="court-header">PISTA</div>
        @for (day of days; track day) {
          <div class="day-col" role="columnheader" data-testid="day-header">
            <span class="name">{{ shortDays[day] }}</span>
            <span class="scale" aria-hidden="true"
              ><span>07h</span><span>15h</span><span>23h</span></span
            >
          </div>
        }
        <div class="edit-col" role="columnheader">
          <span class="cdk-visually-hidden">Editar semana</span>
        </div>
      </div>

      @for (row of rows(); track row.court.id) {
        <div class="row court" role="row" data-testid="court-row" [class.missing]="row.missing">
          <div class="court-col" role="rowheader" data-testid="court-info">
            <span class="code">{{ row.court.name }}</span>
            <span class="kind"
              >{{ typeLabels[row.court.type] }} ·
              {{ row.court.indoor ? 'Cubierta' : 'Exterior' }}</span
            >
            @if (row.schedule; as schedule) {
              <span class="price"
                >{{ schedule.price | currency: 'EUR' }}/turno · {{ schedule.slotMinutes }} min</span
              >
            } @else {
              <span class="price">— sin horario</span>
            }
          </div>
          @for (cell of row.days; track cell.day) {
            <div class="day-col" role="cell">
              <app-schedule-cell
                [courtName]="row.court.name"
                [day]="cell.day"
                [ranges]="cell.ranges"
                [missing]="row.missing"
                [showCreate]="row.missing && cell.day === middleDay"
                (pick)="cellClick.emit({ row, day: cell.day, anchor: $event })"
              />
            </div>
          }
          <div class="edit-col" role="cell">
            <span data-testid="copy-court-tip" [matTooltip]="row.missing ? noSchedule : copyHint">
              <button
                matIconButton
                type="button"
                data-testid="copy-court"
                [disabled]="row.missing"
                [attr.aria-label]="'Aplicar ' + row.court.name + ' a todas las demás pistas'"
                (click)="copyCourt.emit(row.court.id)"
              >
                <mat-icon>content_copy</mat-icon>
              </button>
            </span>
            <button
              matIconButton
              type="button"
              data-testid="edit-week"
              [attr.aria-label]="'Editar semana de ' + row.court.name"
              matTooltip="Editar semana"
              (click)="editWeek.emit(row)"
            >
              <mat-icon>edit</mat-icon>
            </button>
          </div>
        </div>
      } @empty {
        @if (loading()) {
          @for (skeleton of skeletons; track skeleton) {
            <div class="row" data-testid="skeleton-row" aria-hidden="true">
              <div class="court-col"><span class="skeleton line"></span></div>
              @for (day of days; track day) {
                <div class="day-col"><span class="skeleton bar"></span></div>
              }
              <div class="edit-col"></div>
            </div>
          }
        } @else {
          <p class="empty" data-testid="empty">No hay pistas todavía</p>
        }
      }
    </div>
  `,
  styles: `
    .matrix {
      --columns: minmax(180px, 1.4fr) repeat(7, minmax(88px, 1fr)) 96px;
    }
    .row {
      display: grid;
      grid-template-columns: var(--columns);
      align-items: center;
      gap: 4px;
      padding: 6px 12px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .row:last-child {
      border-bottom: 0;
    }
    .row.court:nth-of-type(odd) {
      background: color-mix(in srgb, var(--mat-sys-surface-container-low) 70%, transparent);
    }
    .head {
      padding-block: 10px 8px;
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-medium);
      font-weight: 600;
      letter-spacing: 0.04em;
    }
    .head .day-col {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-inline: 8px;
    }
    .scale {
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 500;
      letter-spacing: 0;
      color: var(--mat-sys-outline);
    }
    .court-col {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .code {
      color: var(--mat-sys-primary);
      font-weight: 700;
      font-size: 15px;
    }
    .kind,
    .price {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }
    .missing .price {
      color: var(--app-on-accent-soft);
      font-weight: 600;
    }
    .edit-col {
      display: flex;
      justify-content: flex-end;
    }
    .skeleton.line {
      display: block;
      width: 70%;
      height: 14px;
    }
    .skeleton.bar {
      display: block;
      height: 14px;
      margin: 10px 8px;
    }
    .empty {
      margin: var(--app-space-2);
    }

    @media (max-width: 1099.98px) {
      .head {
        display: none;
      }
      .row {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        position: relative;
        padding: 12px;
      }
      .row.court:nth-of-type(odd) {
        background: none;
      }
      .edit-col {
        position: absolute;
        top: 8px;
        right: 8px;
      }
      .court-col {
        padding-right: 48px;
        margin-bottom: 4px;
      }
    }
  `,
})
export class ScheduleMatrix {
  readonly rows = input.required<MatrixRow[]>();
  readonly loading = input(false);
  readonly cellClick = output<CellPick>();
  readonly editWeek = output<MatrixRow>();
  /** Apply this court (by id) to all the other courts. */
  readonly copyCourt = output<number>();
  protected readonly copyHint = 'Aplicar esta pista a todas las demás';
  protected readonly noSchedule = NO_SOURCE_SCHEDULE;

  protected readonly days = DAYS;
  protected readonly shortDays = SHORT_DAY_LABELS;
  protected readonly typeLabels = COURT_TYPE_LABELS;
  protected readonly middleDay = MIDDLE_DAY;
  protected readonly skeletons = [1, 2, 3];
}
