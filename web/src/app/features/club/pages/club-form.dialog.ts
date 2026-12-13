import { Component, PendingTasks, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { ClubError, ClubFacade } from '../../../core/club/club.facade';
import { Club, UpdateClubRequest } from '../../../shared/models';

const NAME_MAX_LENGTH = 100;

function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}

/**
 * Create (data = null, name only) or edit (data = club: name and Activo) modal. It saves through the facade,
 * which reloads the clubs, and closes with the saved club; it stays open on errors, showing a duplicate name
 * (409) on the name field and any other refusal (the default club cannot be deactivated) as a message.
 */
@Component({
  selector: 'app-club-form-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatCheckboxModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ club ? 'Editar club' : 'Nuevo club' }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-dialog-content>
        <mat-form-field>
          <mat-label>Nombre</mat-label>
          <input matInput formControlName="name" />
          @if (form.controls.name.errors; as errors) {
            <mat-error>
              {{
                errors['server'] ??
                  (errors['required'] ? 'El nombre es obligatorio.' : 'Máximo 100 caracteres.')
              }}
            </mat-error>
          }
        </mat-form-field>

        @if (club) {
          <mat-checkbox formControlName="active">Activo</mat-checkbox>
          <p class="hint">
            Un club inactivo no se puede elegir en el panel ni en la app; sus datos se conservan.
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
      min-width: 320px;
    }
    .hint {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .failure {
      color: var(--mat-sys-error);
      margin: 0;
    }
  `,
})
export class ClubFormDialog {
  private readonly facade = inject(ClubFacade);
  private readonly pendingTasks = inject(PendingTasks);
  protected readonly dialogRef = inject(MatDialogRef<ClubFormDialog, Club>);
  protected readonly club = inject<Club | null>(MAT_DIALOG_DATA, { optional: true });

  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);

  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly form = this.fb.group({
    name: [this.club?.name ?? '', [notBlank, Validators.maxLength(NAME_MAX_LENGTH)]],
    active: [this.club?.active ?? true],
  });

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) {
      return;
    }
    const name = this.form.controls.name.value.trim();
    const changes = this.club ? this.changesTo(this.club, name) : null;
    if (changes && Object.keys(changes).length === 0) {
      this.dialogRef.close();
      return;
    }

    this.saving.set(true);
    this.failure.set(null);
    const done = this.pendingTasks.add();
    try {
      const saved = this.club
        ? await this.facade.updateClub(this.club.id, changes!)
        : await this.facade.createClub({ name });
      this.dialogRef.close(saved);
    } catch (error) {
      this.show(error instanceof ClubError ? error : new ClubError('No se pudo guardar el club.'));
    } finally {
      this.saving.set(false);
      done();
    }
  }

  private changesTo(club: Club, name: string): UpdateClubRequest {
    const active = this.form.controls.active.value;
    return {
      ...(name !== club.name && { name }),
      ...(active !== club.active && { active }),
    };
  }

  private show(error: ClubError): void {
    if (error.fieldErrors.name) {
      this.form.controls.name.setErrors({ server: error.fieldErrors.name });
    }
    this.failure.set(error.fieldErrors.name ? null : error.message);
  }
}
