import { Component, PendingTasks, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { AuthFacade, ProfileError, ProfileField } from '../../../core/auth/auth.facade';
import { NAME_ERROR, PHONE_ERROR, nameRule, phoneRule } from '../../../core/auth/profile-rules';
import { User } from '../../models';

/** The owner edits their own name and phone (user menu → "Mi perfil"). Closes with the updated user. */
@Component({
  selector: 'app-profile-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title data-testid="title">Mi perfil</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <mat-form-field>
          <mat-label>Nombre</mat-label>
          <input matInput formControlName="name" autocomplete="name" />
          @if (form.controls.name.errors; as errors) {
            <mat-error data-testid="name-error">{{ errors['server'] ?? nameError }}</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Teléfono</mat-label>
          <input
            matInput
            type="tel"
            formControlName="phone"
            autocomplete="tel"
            placeholder="Sin teléfono"
          />
          <mat-hint data-testid="phone-hint"
            >Ej.: 600111222 o +34600111222. Vacío = sin teléfono.</mat-hint
          >
          @if (form.controls.phone.errors; as errors) {
            <mat-error data-testid="phone-error">{{ errors['server'] ?? phoneError }}</mat-error>
          }
        </mat-form-field>
        <div class="email">
          <span class="label">Email</span>
          <span data-testid="email">{{ user?.email }}</span>
          <span class="note" data-testid="email-note">El email no se puede cambiar</span>
        </div>
        @if (failure(); as message) {
          <p class="failure" role="alert" data-testid="save-error">{{ message }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" data-testid="cancel" (click)="dialogRef.close()">
          Cancelar
        </button>
        <button matButton="filled" type="submit" data-testid="save" [disabled]="!canSave()">
          Guardar
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    mat-form-field {
      display: block;
      margin-bottom: var(--app-space-1);
    }
    .email {
      display: grid;
      gap: 2px;
      margin: var(--app-space-1) 0;
    }
    .email .label,
    .email .note {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .failure {
      color: var(--mat-sys-error);
      margin: 0;
    }
  `,
})
export class ProfileDialog {
  private readonly auth = inject(AuthFacade);
  private readonly pendingTasks = inject(PendingTasks);
  protected readonly dialogRef = inject(MatDialogRef<ProfileDialog, User>);
  protected readonly user = this.auth.currentUser();

  protected readonly nameError = NAME_ERROR;
  protected readonly phoneError = PHONE_ERROR;
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.user?.name ?? '', nameRule],
    phone: [this.user?.phone ?? '', phoneRule],
  });

  /** Something changed (trimmed, blank phone = none), the form is valid and nothing is being saved. */
  protected canSave(): boolean {
    const { name, phone } = this.form.getRawValue();
    const changed =
      name.trim() !== (this.user?.name ?? '') ||
      (phone.trim() || null) !== (this.user?.phone ?? null);
    return changed && this.form.valid && !this.saving();
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }
    this.saving.set(true);
    this.failure.set(null);
    const done = this.pendingTasks.add();
    try {
      this.dialogRef.close(await this.auth.updateProfile(this.form.getRawValue()));
    } catch (error) {
      this.show(
        error instanceof ProfileError ? error : new ProfileError('No se pudo guardar tu perfil.'),
      );
    } finally {
      this.saving.set(false);
      done();
    }
  }

  private show(error: ProfileError): void {
    const fields = Object.entries(error.fieldErrors) as [ProfileField, string][];
    for (const [field, message] of fields) {
      this.form.controls[field].setErrors({ server: message });
      this.form.controls[field].markAsTouched();
    }
    this.failure.set(fields.length ? null : error.message);
  }
}
