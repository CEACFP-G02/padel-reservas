import { Component, PendingTasks, inject, signal } from '@angular/core';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { DayOfWeek, IsoTime, Schedule } from '../../../shared/models';
import { DAY_LABELS } from '../../schedule/schedule-labels';
import { ScheduleError } from '../../schedule/schedule.facade';
import { DayRange, DayRangeDraft, validateDayRanges } from '../schedule-matrix.utils';
import { SchedulesFacade } from '../schedules.facade';

export interface DayEditorDialogData {
  courtId: number;
  courtName: string;
  day: DayOfWeek;
  slotMinutes: number;
  ranges: DayRange[];
}

type RangeGroup = FormGroup<{
  open: FormControl<IsoTime | null>;
  close: FormControl<IsoTime | null>;
}>;

/**
 * Edits one day of a court's schedule: a list of from/to ranges (none = closed), within 07:00–23:00, not
 * overlapping. Saves the full schedule with only that day replaced and closes with it; empty on cancel.
 */
@Component({
  selector: 'app-day-editor-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <h2 mat-dialog-title>Editar día · {{ data.courtName }} · {{ dayLabel }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        @if (ranges.length === 0) {
          <p class="hint">Sin tramos: el día quedará cerrado.</p>
        }
        <div formArrayName="ranges" class="ranges">
          @for (range of ranges.controls; track range; let i = $index) {
            <div class="range" [formGroupName]="i" data-testid="range">
              <div class="row">
                <mat-form-field subscriptSizing="dynamic">
                  <mat-label>Desde</mat-label>
                  <input matInput type="time" formControlName="open" min="07:00" max="23:00" />
                </mat-form-field>
                <mat-form-field subscriptSizing="dynamic">
                  <mat-label>Hasta</mat-label>
                  <input matInput type="time" formControlName="close" min="07:00" max="23:00" />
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
              @if (submitted() && errors()[i]; as message) {
                <p class="failure" role="alert" data-testid="range-error">{{ message }}</p>
              }
            </div>
          }
        </div>
        <button matButton type="button" (click)="addRange()">
          <mat-icon>add</mat-icon> Añadir tramo
        </button>
        <p class="hint">
          Entre las 07:00 y las 23:00, sin solapes. Turnos de {{ data.slotMinutes }} min.
        </p>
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
      min-width: min(420px, 80vw);
    }
    .ranges {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .row mat-form-field {
      flex: 1;
    }
    .hint {
      color: var(--mat-sys-on-surface-variant);
      margin: 0;
    }
    .failure {
      color: var(--mat-sys-error);
      margin: 4px 0 0;
    }
  `,
})
export class DayEditorDialog {
  private readonly facade = inject(SchedulesFacade);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly fb = inject(FormBuilder);
  protected readonly dialogRef = inject(MatDialogRef<DayEditorDialog, Schedule>);
  protected readonly data = inject<DayEditorDialogData>(MAT_DIALOG_DATA);
  protected readonly dayLabel = DAY_LABELS[this.data.day];

  protected readonly form = this.fb.group({
    ranges: this.fb.array<RangeGroup>(this.data.ranges.map((r) => this.rangeGroup(r))),
  });
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly errors = signal<(string | null)[]>([]);

  protected get ranges(): FormArray<RangeGroup> {
    return this.form.controls.ranges;
  }

  protected addRange(): void {
    this.ranges.push(this.rangeGroup());
  }

  protected removeRange(index: number): void {
    this.ranges.removeAt(index);
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.failure.set(null);
    const drafts: DayRangeDraft[] = this.ranges.getRawValue();
    const errors = validateDayRanges(drafts, this.data.slotMinutes);
    this.errors.set(errors);
    if (errors.some((error) => error !== null) || this.saving()) {
      return;
    }

    const ranges = (drafts as DayRange[]).sort((a, b) => a.open.localeCompare(b.open));
    this.saving.set(true);
    const done = this.pendingTasks.add();
    try {
      this.dialogRef.close(await this.facade.updateDay(this.data.courtId, this.data.day, ranges));
    } catch (error) {
      this.failure.set(
        error instanceof ScheduleError ? error.message : 'No se pudo guardar el horario.',
      );
    } finally {
      this.saving.set(false);
      done();
    }
  }

  private rangeGroup(range?: DayRange): RangeGroup {
    return this.fb.group({
      open: this.fb.control<IsoTime | null>(range?.open ?? null),
      close: this.fb.control<IsoTime | null>(range?.close ?? null),
    });
  }
}
