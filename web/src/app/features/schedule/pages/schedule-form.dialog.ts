import { Component, PendingTasks, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import {
  DayOfWeek,
  IsoTime,
  Schedule,
  UpdateScheduleRequest,
  WeekdayHours,
} from '../../../shared/models';
import { DAYS, DAY_LABELS } from '../schedule-labels';
import {
  RangeDraft,
  SLOT_MINUTES_MAX,
  SLOT_MINUTES_MIN,
  applyDayToWeek,
  rangeErrors,
} from '../schedule-rules';
import { SchedulesFacade } from '../../schedules/schedules.facade';
import { SCHEDULE_FIELD_MESSAGES, ScheduleError, ScheduleField } from '../schedule.facade';

export interface ScheduleFormDialogData {
  /** The court whose week is saved; null edits the weekly template, which is returned without saving. */
  courtId: number | null;
  courtName?: string;
  /** Current schedule (or template), or null when there is none yet. */
  schedule: Schedule | null;
}

type RangeGroup = FormGroup<{
  day: FormControl<DayOfWeek | null>;
  open: FormControl<IsoTime | null>;
  close: FormControl<IsoTime | null>;
}>;

const integer: ValidatorFn = (control: AbstractControl<number | null>) =>
  control.value === null || Number.isInteger(control.value) ? null : { integer: true };

const atMostTwoDecimals: ValidatorFn = (control: AbstractControl<number | null>) => {
  const value = control.value;
  return value === null || Math.abs(value * 100 - Math.round(value * 100)) < 1e-9
    ? null
    : { decimals: true };
};

/**
 * Week editor: a court's whole weekly schedule (slot length, slot price and opening ranges), saved with a PUT
 * through the facade, or the weekly template (no court), returned as is. Applies the backend rules before
 * sending; a rejected save keeps the dialog open with the API message. Closes with the schedule, or empty on
 * cancel.
 */
@Component({
  selector: 'app-schedule-form-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ title }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <div class="row">
          <mat-form-field>
            <mat-label>Duración del turno (min)</mat-label>
            <input
              matInput
              type="number"
              formControlName="slotMinutes"
              min="30"
              max="240"
              step="30"
            />
            <mat-error>{{
              form.controls.slotMinutes.errors?.['server'] ?? fieldMessages.slotMinutes
            }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Precio por turno (€)</mat-label>
            <input matInput type="number" formControlName="price" min="0" step="0.01" />
            @if (form.controls.price.errors; as errors) {
              <mat-error>{{
                errors['server'] ??
                  (errors['required'] ? 'El precio es obligatorio.' : fieldMessages.price)
              }}</mat-error>
            }
          </mat-form-field>
        </div>

        <h3>Tramos de apertura</h3>
        @if (ranges.length === 0) {
          <p class="hint">Sin tramos: la pista estará cerrada toda la semana.</p>
        }
        <div formArrayName="ranges">
          @for (range of ranges.controls; track range; let i = $index) {
            <div class="range" [formGroupName]="i" data-testid="range">
              <div class="row">
                <mat-form-field>
                  <mat-label>Día</mat-label>
                  <mat-select formControlName="day">
                    @for (day of days; track day) {
                      <mat-option [value]="day">{{ dayLabels[day] }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field>
                  <mat-label>Apertura</mat-label>
                  <input matInput type="time" formControlName="open" />
                </mat-form-field>
                <mat-form-field>
                  <mat-label>Cierre</mat-label>
                  <input matInput type="time" formControlName="close" />
                </mat-form-field>
                <button
                  matIconButton
                  type="button"
                  (click)="removeRange(i)"
                  aria-label="Quitar tramo"
                >
                  <mat-icon>delete</mat-icon>
                </button>
              </div>
              @if (submitted() && rangeError(i); as message) {
                <p class="failure" role="alert" data-testid="range-error">{{ message }}</p>
              }
            </div>
          }
        </div>
        <button matButton type="button" (click)="addRange()">
          <mat-icon>add</mat-icon> Añadir tramo
        </button>

        <div class="apply-all">
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Día de referencia</mat-label>
            <mat-select [formControl]="applySource" data-testid="apply-source">
              @for (day of days; track day) {
                <mat-option [value]="day">{{ dayLabels[day] }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <button
            matButton="tonal"
            type="button"
            data-testid="apply-all"
            [disabled]="!canApplyToAll()"
            (click)="applyToAll()"
          >
            <mat-icon>content_copy</mat-icon> Aplicar a todos los días
          </button>
        </div>
        @if (applied(); as day) {
          <p class="hint" role="status" data-testid="apply-done">
            Tramos del {{ day }} aplicados a todos los días. Puedes ajustar cada día por separado.
          </p>
        }

        @if (failure(); as message) {
          <p class="failure" role="alert" data-testid="form-error">{{ message }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" (click)="dialogRef.close()">Cancelar</button>
        <button matButton="filled" type="submit" [disabled]="saving()">Guardar</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    mat-dialog-content {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 560px;
    }
    .row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      flex-wrap: wrap;
    }
    h3 {
      margin: 8px 0 0;
    }
    .apply-all {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding: 12px;
      border-radius: var(--app-radius-sm);
      background: var(--mat-sys-surface-container-low);
    }
    .hint {
      color: var(--mat-sys-on-surface-variant);
      margin: 0;
    }
    .failure {
      color: var(--mat-sys-error);
      margin: 0 0 8px;
    }
  `,
})
export class ScheduleFormDialog {
  private readonly facade = inject(SchedulesFacade);
  private readonly pendingTasks = inject(PendingTasks);
  protected readonly dialogRef = inject(MatDialogRef<ScheduleFormDialog, Schedule>);
  protected readonly data = inject<ScheduleFormDialogData>(MAT_DIALOG_DATA);
  protected readonly days = DAYS;
  protected readonly dayLabels = DAY_LABELS;
  protected readonly fieldMessages = SCHEDULE_FIELD_MESSAGES;
  protected readonly title =
    this.data.courtId === null
      ? 'Plantilla semanal'
      : `${this.data.schedule ? 'Editar horario' : 'Crear horario'}${this.data.courtName ? ` · ${this.data.courtName}` : ''}`;

  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly failure = signal<string | null>(null);

  private readonly fb = inject(FormBuilder);
  protected readonly form = this.fb.group(
    {
      slotMinutes: this.fb.control<number | null>(this.data.schedule?.slotMinutes ?? 60, [
        Validators.required,
        Validators.min(SLOT_MINUTES_MIN),
        Validators.max(SLOT_MINUTES_MAX),
        integer,
      ]),
      price: this.fb.control<number | null>(this.data.schedule?.price ?? null, [
        Validators.required,
        Validators.min(0),
        atMostTwoDecimals,
      ]),
      ranges: this.fb.array<RangeGroup>(
        (this.data.schedule?.weekdays ?? []).map((range) => this.rangeGroup(range)),
      ),
    },
    { validators: (group) => this.validateRanges(group) },
  );

  /** The day whose ranges "Aplicar a todos los días" copies to the whole week. */
  protected readonly applySource = new FormControl<DayOfWeek>(
    this.data.schedule?.weekdays[0]?.day ?? 'MONDAY',
    { nonNullable: true },
  );
  protected readonly applied = signal<string | null>(null);
  private readonly rangesValue = toSignal(this.form.controls.ranges.valueChanges, {
    initialValue: this.form.controls.ranges.value,
  });
  private readonly sourceDay = toSignal(this.applySource.valueChanges, {
    initialValue: this.applySource.value,
  });
  protected readonly canApplyToAll = computed(() =>
    this.rangesValue().some((range) => range.day === this.sourceDay()),
  );

  protected get ranges(): FormArray<RangeGroup> {
    return this.form.controls.ranges;
  }

  protected addRange(): void {
    this.ranges.push(this.rangeGroup());
  }

  protected removeRange(index: number): void {
    this.ranges.removeAt(index);
  }

  /** Copies the reference day's ranges to every weekday; each day stays editable afterwards. */
  protected applyToAll(): void {
    const source = this.applySource.value;
    const week = applyDayToWeek(this.ranges.getRawValue() as RangeDraft[], source);
    this.ranges.clear();
    week.forEach((range) => this.ranges.push(this.rangeGroup(range)));
    this.applied.set(DAY_LABELS[source].toLowerCase());
  }

  protected rangeError(index: number): string | null {
    return (this.form.errors?.['ranges'] as (string | null)[] | undefined)?.[index] ?? null;
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) {
      return;
    }

    if (this.data.courtId === null) {
      this.dialogRef.close(this.request());
      return;
    }

    this.saving.set(true);
    this.failure.set(null);
    const done = this.pendingTasks.add();
    try {
      this.dialogRef.close(await this.facade.saveWeek(this.data.courtId, this.request()));
    } catch (error) {
      this.show(
        error instanceof ScheduleError
          ? error
          : new ScheduleError('No se pudo guardar el horario.'),
      );
    } finally {
      this.saving.set(false);
      done();
    }
  }

  private rangeGroup(range?: RangeDraft): RangeGroup {
    return this.fb.group({
      day: this.fb.control<DayOfWeek | null>(range?.day ?? null),
      open: this.fb.control<IsoTime | null>(range?.open ?? null),
      close: this.fb.control<IsoTime | null>(range?.close ?? null),
    });
  }

  private validateRanges(group: AbstractControl): ValidationErrors | null {
    const { slotMinutes, ranges } = (group as typeof this.form).getRawValue();
    const slotValid = (group as typeof this.form).controls.slotMinutes.valid;
    const errors = rangeErrors(ranges as RangeDraft[], slotValid ? slotMinutes : null);
    return errors.some((error) => error !== null) ? { ranges: errors } : null;
  }

  /** Ranges in weekday order, then by opening time. */
  private request(): UpdateScheduleRequest {
    const { slotMinutes, price, ranges } = this.form.getRawValue();
    const weekdays = (ranges as WeekdayHours[])
      .map(({ day, open, close }) => ({ day, open, close }))
      .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.open.localeCompare(b.open));
    return { slotMinutes: slotMinutes!, price: price!, weekdays };
  }

  private show(error: ScheduleError): void {
    for (const [field, message] of Object.entries(error.fieldErrors) as [ScheduleField, string][]) {
      this.form.controls[field].setErrors({ server: message });
    }
    this.failure.set(error.message);
  }
}
