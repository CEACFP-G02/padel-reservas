import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerInputEvent, MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';

import { Booking, CourtSlotState, SlotOccupancy } from '../../../shared/models';
import { toIsoDate } from '../../../shared/util/date';
import {
  ManualBookingDialog,
  ManualBookingDialogData,
} from '../../booking/pages/manual-booking.dialog';
import { fromIsoDate, todayIso } from '../../stats/stats-dates.utils';
import { SlotRow } from '../components/slot-row';
import { OccupancyFacade } from '../occupancy.facade';

const SNACK_DURATION = { duration: 4000 };

/** `HH:mm` of now, comparable with slot starts. */
const nowTime = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

/**
 * OWNER "Ocupación": one day across every active court — KPIs, then one row per slot with booked / open courts;
 * a row expands to each court's state, and a free court of a slot not yet started can be booked for a client.
 */
@Component({
  selector: 'app-occupancy-page',
  imports: [
    SlotRow,
    DatePipe,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  template: `
    <header class="page-header">
      <div class="titles">
        <h1>Ocupación</h1>
        <p class="subtitle muted" data-testid="subtitle">
          Turnos ocupados y libres de todas las pistas
        </p>
      </div>
      <span class="spacer"></span>
      <div class="day-nav">
        <button
          matIconButton
          type="button"
          data-testid="prev-day"
          aria-label="Día anterior"
          (click)="facade.prevDay()"
        >
          <mat-icon>chevron_left</mat-icon>
        </button>
        <mat-form-field subscriptSizing="dynamic" class="date-field">
          <mat-label>Día</mat-label>
          <input
            matInput
            data-testid="date"
            [matDatepicker]="picker"
            [value]="selectedDate()"
            (dateChange)="pickDate($event)"
          />
          <mat-datepicker-toggle matIconSuffix [for]="picker" />
          <mat-datepicker #picker />
        </mat-form-field>
        <button
          matIconButton
          type="button"
          data-testid="next-day"
          aria-label="Día siguiente"
          (click)="facade.nextDay()"
        >
          <mat-icon>chevron_right</mat-icon>
        </button>
        <button
          type="button"
          class="today-chip"
          data-testid="today"
          [class.active]="isToday()"
          (click)="facade.today()"
        >
          Hoy
        </button>
      </div>
    </header>

    <p class="day-label" data-testid="day-label">{{ selectedDate() | date: 'fullDate' }}</p>

    @if (facade.error(); as error) {
      <div class="error" role="alert" data-testid="load-error">
        <mat-icon>error_outline</mat-icon>
        <span>{{ error }}</span>
        <span class="spacer"></span>
        <button matButton type="button" data-testid="retry" (click)="facade.refresh()">
          Reintentar
        </button>
      </div>
    }

    <div class="kpis">
      @for (kpi of kpiTiles(); track kpi.label) {
        <div class="kpi" [class]="'kpi ' + kpi.tone" data-testid="kpi">
          <span class="value">{{ kpi.value }}</span>
          <span class="label">{{ kpi.label }}</span>
        </div>
      }
    </div>

    <div class="table-card" [class.loading]="facade.loading()">
      @if (facade.day(); as day) {
        @for (slot of day.slots; track slot.start) {
          <app-slot-row
            [slot]="slot"
            [expanded]="expanded() === slot.start"
            [bookable]="bookable(slot)"
            (toggle)="toggle(slot)"
            (book)="book(slot, $event)"
          />
        } @empty {
          <p class="empty-state" data-testid="empty">No hay pistas abiertas este día</p>
        }
      } @else if (facade.loading()) {
        @for (row of skeletons; track row) {
          <div class="skeleton-row" data-testid="skeleton-row" aria-hidden="true">
            <span class="skeleton time"></span>
            <span class="skeleton bar"></span>
          </div>
        }
      }
    </div>

    <div class="legend" data-testid="legend">
      <span class="key"><span class="swatch booked"></span>Ocupado</span>
      <span class="key"><span class="swatch free"></span>Libre</span>
      <span class="key"><span class="swatch blocked"></span>Bloqueado</span>
      <span class="key"><span class="swatch closed"></span>Cerrado</span>
    </div>
  `,
  styles: `
    .titles {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .subtitle,
    .day-label {
      margin: 0;
    }
    .day-label {
      margin: calc(-1 * var(--app-space-2)) 0 var(--app-space-2);
      color: var(--mat-sys-on-surface-variant);
    }
    .day-label::first-letter {
      text-transform: uppercase;
    }
    .day-nav {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .date-field {
      width: 170px;
    }
    .today-chip {
      margin-left: 4px;
      padding: 6px 14px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      background: var(--mat-sys-surface-container-lowest);
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      font-weight: 600;
      cursor: pointer;
    }
    .today-chip.active {
      background: var(--mat-sys-primary-container);
      border-color: transparent;
      color: var(--mat-sys-on-primary-container);
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--app-space-2);
      margin-bottom: var(--app-space-2);
    }
    .kpi {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 14px 18px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-left: 4px solid var(--mat-sys-primary);
      border-radius: var(--app-radius);
      background: var(--mat-sys-surface-container-lowest);
      box-shadow: var(--app-shadow-sm);
    }
    .kpi.slate {
      border-left-color: var(--mat-sys-outline);
    }
    .kpi.amber {
      border-left-color: var(--app-accent);
    }
    .kpi .value {
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }
    .kpi .label {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-large);
    }
    .table-card {
      transition: opacity 150ms ease;
    }
    .table-card.loading {
      opacity: 0.6;
    }
    .empty-state {
      margin: 0;
      padding: var(--app-space-4) var(--app-space-2);
      text-align: center;
      color: var(--mat-sys-on-surface-variant);
    }
    .skeleton-row {
      display: grid;
      grid-template-columns: 104px 1fr;
      gap: 16px;
      padding: 14px 16px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .skeleton.time,
    .skeleton.bar {
      display: block;
      height: 14px;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 20px;
      margin-top: var(--app-space-2);
      font: var(--mat-sys-body-small);
    }
    .key {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .swatch {
      display: inline-block;
      width: 22px;
      height: 10px;
      border-radius: 5px;
      box-sizing: border-box;
    }
    .swatch.booked {
      background: var(--mat-sys-primary);
    }
    .swatch.free {
      border: 1px solid var(--mat-sys-primary);
      background: var(--mat-sys-surface-container-high);
    }
    .swatch.blocked {
      border: 1px dashed var(--app-accent);
      background: var(--app-accent-soft);
    }
    .swatch.closed {
      background: var(--mat-sys-outline-variant);
    }
    @media (max-width: 599.98px) {
      .kpis {
        grid-template-columns: 1fr;
      }
      .day-nav {
        flex-wrap: wrap;
      }
    }
  `,
})
export class OccupancyPage {
  protected readonly facade = inject(OccupancyFacade);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly skeletons = [1, 2, 3, 4, 5];
  /** Start of the expanded slot; one at a time. */
  protected readonly expanded = signal<string | null>(null);
  protected readonly selectedDate = computed(() => fromIsoDate(this.facade.date()));
  protected readonly isToday = computed(() => this.facade.date() === todayIso());

  protected readonly kpiTiles = computed(() => {
    const kpis = this.facade.kpis();
    return [
      { label: 'Ocupados', value: kpis ? String(kpis.booked) : '—', tone: 'teal' },
      { label: 'Libres', value: kpis ? String(kpis.free) : '—', tone: 'slate' },
      { label: 'Ocupación', value: kpis ? `${kpis.occupancy} %` : '—', tone: 'amber' },
    ];
  });

  constructor() {
    void this.facade.today();
    // A new day starts collapsed.
    effect(() => {
      this.facade.date();
      this.expanded.set(null);
    });
  }

  protected pickDate(event: MatDatepickerInputEvent<Date>): void {
    if (event.value) {
      void this.facade.load(toIsoDate(event.value));
    }
  }

  protected toggle(slot: SlotOccupancy): void {
    this.expanded.update((current) => (current === slot.start ? null : slot.start));
  }

  /** Today's slots that have not started, and every slot of a later day. */
  protected bookable(slot: SlotOccupancy): boolean {
    const date = this.facade.date();
    const today = todayIso();
    return date > today || (date === today && slot.start > nowTime());
  }

  /** Manual booking of a free court for a client; the day is refreshed once booked (or found taken). */
  protected book(slot: SlotOccupancy, court: CourtSlotState): void {
    const data: ManualBookingDialogData = {
      courtId: court.courtId,
      courtName: court.name,
      date: this.facade.date(),
      start: slot.start,
      end: slot.end,
    };
    const dialogRef = this.dialog.open<ManualBookingDialog, ManualBookingDialogData, Booking>(
      ManualBookingDialog,
      {
        data,
      },
    );
    dialogRef.afterClosed().subscribe((booking) => {
      if (booking) {
        this.notify(`Reserva creada para ${booking.userName}.`);
      } else if (dialogRef.componentInstance?.slotTaken()) {
        this.notify('Ese turno ya estaba ocupado. Ocupación actualizada.');
      } else {
        return;
      }
      void this.facade.refresh();
    });
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'OK', SNACK_DURATION);
  }
}
