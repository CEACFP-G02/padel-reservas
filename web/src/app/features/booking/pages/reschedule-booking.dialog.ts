import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerInputEvent, MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { Booking, IsoDate, RescheduleSlot } from '../../../shared/models';
import { toIsoDate } from '../../../shared/util/date';
import { addDays, fromIsoDate, todayIso } from '../../stats/stats-dates.utils';
import { BookingError, BookingFacade } from '../booking.facade';

/**
 * Owner moves a CONFIRMED booking to other consecutive slots of the same court, today or later.
 * Closes with the rescheduled booking; on 409/400 it stays open showing the reason. Closes empty on cancel.
 */
@Component({
  selector: 'app-reschedule-booking-dialog',
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    DatePipe,
  ],
  template: `
    <h2 mat-dialog-title>Reprogramar reserva #{{ booking.id }}</h2>
    <mat-dialog-content>
      <p class="muted context">{{ booking.courtName }} · {{ booking.userName }}</p>
      <div class="day-nav">
        <button
          matIconButton
          type="button"
          data-testid="prev-day"
          aria-label="Día anterior"
          [disabled]="date() <= today"
          (click)="load(shift(-1))"
        >
          <mat-icon>chevron_left</mat-icon>
        </button>
        <mat-form-field subscriptSizing="dynamic" class="date-field">
          <mat-label>Día</mat-label>
          <input
            matInput
            [matDatepicker]="picker"
            [min]="minDate"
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
          (click)="load(shift(1))"
        >
          <mat-icon>chevron_right</mat-icon>
        </button>
      </div>
      <p class="day-label">{{ selectedDate() | date: 'fullDate' }}</p>

      @if (slots(); as slots) {
        @if (slots.length) {
          <div class="slots" role="group" aria-label="Turnos">
            @for (slot of slots; track slot.start) {
              <button
                type="button"
                class="slot"
                data-testid="slot"
                [class.current]="slot.current"
                [attr.aria-pressed]="picked().has(slot.start)"
                [disabled]="!slot.available || busy()"
                (click)="toggle(slot)"
              >
                {{ slot.start }}–{{ slot.end }}
              </button>
            }
          </div>
          @if (!consecutive()) {
            <p class="hint" data-testid="hint">Elige turnos consecutivos.</p>
          }
        } @else {
          <p class="muted" data-testid="no-slots">La pista no abre este día.</p>
        }
      } @else if (!loadError()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (loadError() ?? error(); as message) {
        <p class="error" role="alert">{{ message }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" data-testid="close" (click)="dialogRef.close()">
        Cancelar
      </button>
      <button
        matButton="filled"
        type="button"
        data-testid="submit"
        [disabled]="!canSubmit()"
        (click)="submit()"
      >
        Reprogramar
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content {
      min-width: min(420px, 80vw);
    }
    .context {
      margin: 0 0 var(--app-space-1);
    }
    .day-nav {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .date-field {
      flex: 1;
    }
    .day-label {
      margin: var(--app-space-1) 0;
      color: var(--mat-sys-on-surface-variant);
    }
    .day-label::first-letter {
      text-transform: uppercase;
    }
    .slots {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
      gap: 8px;
    }
    .slot {
      padding: 8px 6px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius-sm);
      background: var(--mat-sys-surface-container-lowest);
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-label-large);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      transition:
        background-color 120ms ease,
        border-color 120ms ease;
    }
    .slot.current {
      border-style: dashed;
      border-color: var(--mat-sys-primary);
    }
    .slot[aria-pressed='true'] {
      background: var(--mat-sys-primary);
      border-color: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .slot:disabled {
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-outline);
      cursor: not-allowed;
      text-decoration: line-through;
    }
    .hint {
      margin: var(--app-space-1) 0 0;
      color: var(--app-warn);
    }
    .error {
      margin: var(--app-space-1) 0 0;
    }
  `,
})
export class RescheduleBookingDialog {
  protected readonly dialogRef = inject(MatDialogRef<RescheduleBookingDialog, Booking>);
  protected readonly booking = inject<Booking>(MAT_DIALOG_DATA);
  private readonly facade = inject(BookingFacade);

  protected readonly today = todayIso();
  protected readonly minDate = fromIsoDate(this.today);
  private readonly ownStarts = this.booking.slots.map((slot) => slot.start);

  protected readonly date = signal<IsoDate>(
    this.booking.date > this.today ? this.booking.date : this.today,
  );
  protected readonly selectedDate = computed(() => fromIsoDate(this.date()));
  protected readonly slots = signal<RescheduleSlot[] | null>(null);
  protected readonly picked = signal<ReadonlySet<string>>(new Set());
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** Picked slots in time order. */
  private readonly chosen = computed(() =>
    (this.slots() ?? []).filter((slot) => this.picked().has(slot.start)),
  );
  protected readonly consecutive = computed(() =>
    this.chosen().every((slot, i, all) => i === 0 || all[i - 1].end === slot.start),
  );
  private readonly unchanged = computed(
    () =>
      this.date() === this.booking.date &&
      this.picked().size === this.ownStarts.length &&
      this.ownStarts.every((start) => this.picked().has(start)),
  );
  protected readonly canSubmit = computed(
    () => this.chosen().length > 0 && this.consecutive() && !this.unchanged() && !this.busy(),
  );

  /** Latest requested day, so a slow response never replaces a newer one. */
  private loading: IsoDate | null = null;

  constructor() {
    void this.load(this.date());
  }

  protected shift(days: number): IsoDate {
    return addDays(this.date(), days);
  }

  protected pickDate(event: MatDatepickerInputEvent<Date>): void {
    if (event.value) {
      void this.load(toIsoDate(event.value));
    }
  }

  protected async load(date: IsoDate): Promise<void> {
    this.loading = date;
    this.date.set(date);
    this.slots.set(null);
    this.loadError.set(null);
    this.picked.set(new Set(date === this.booking.date ? this.ownStarts : []));
    try {
      const slots = await this.facade.rescheduleSlots(this.booking, date);
      if (this.loading === date) {
        this.slots.set(slots);
      }
    } catch (error) {
      if (this.loading === date) {
        this.loadError.set(
          error instanceof BookingError ? error.message : 'No se pudieron cargar los turnos.',
        );
      }
    }
  }

  protected toggle(slot: RescheduleSlot): void {
    this.error.set(null);
    this.picked.update((picked) => {
      const next = new Set(picked);
      if (!next.delete(slot.start)) {
        next.add(slot.start);
      }
      return next;
    });
  }

  protected async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const booking = await this.facade.rescheduleBooking(this.booking.id, {
        date: this.date(),
        slots: this.chosen().map(({ start, end }) => ({ start, end })),
      });
      this.dialogRef.close(booking);
    } catch (error) {
      const failure =
        error instanceof BookingError
          ? error
          : new BookingError('No se pudo reprogramar la reserva.');
      this.error.set(failure.message);
      if (failure.slotTaken) {
        await this.load(this.date());
      }
    } finally {
      this.busy.set(false);
    }
  }
}
