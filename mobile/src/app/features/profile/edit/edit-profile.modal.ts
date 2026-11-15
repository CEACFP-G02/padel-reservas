import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { IonButton, IonInput, IonItem, IonLabel, IonList, IonNote, ModalController } from '@ionic/angular';

import { NAME_ERROR, PHONE_ERROR, nameRule, phoneRule } from '../profile-rules';
import { ProfileFacade, ProfileField } from '../profile.facade';

/** Edits the client's own name and phone (fade modal). Closes with role `saved` once updated, `cancel` otherwise. */
@Component({
  selector: 'app-edit-profile-modal',
  imports: [ReactiveFormsModule, IonList, IonItem, IonInput, IonLabel, IonNote, IonButton],
  template: `
    <form class="sheet" [formGroup]="form" (ngSubmit)="save()">
      <h2>Editar perfil</h2>
      <ion-list inset="true">
        <ion-item>
          <ion-input label="Nombre" labelPlacement="stacked" autocomplete="name" formControlName="name" data-testid="name" />
        </ion-item>
        @if (errorOf('name'); as message) {
          <p class="field-error" role="alert" data-testid="name-error">{{ message }}</p>
        }
        <ion-item>
          <ion-input
            label="Teléfono"
            labelPlacement="stacked"
            type="tel"
            inputmode="tel"
            autocomplete="tel"
            placeholder="Sin teléfono"
            formControlName="phone"
            data-testid="phone"
          />
        </ion-item>
        @if (errorOf('phone'); as message) {
          <p class="field-error" role="alert" data-testid="phone-error">{{ message }}</p>
        } @else {
          <p class="hint" data-testid="phone-hint">Ej.: 600111222 o +34600111222. Déjalo vacío si no quieres teléfono.</p>
        }
        <ion-item lines="none">
          <ion-label>Email</ion-label>
          <ion-note slot="end" data-testid="email">{{ email }}</ion-note>
        </ion-item>
        <p class="hint" data-testid="email-note">El email no se puede cambiar</p>
      </ion-list>
      @if (saveError(); as message) {
        <p class="field-error" role="alert" data-testid="save-error">{{ message }}</p>
      }
      <ion-button expand="block" type="button" data-testid="save" [disabled]="!canSave()" (click)="save()">
        Guardar
      </ion-button>
      <ion-button expand="block" fill="clear" color="medium" type="button" data-testid="cancel" (click)="cancel()">
        Cancelar
      </ion-button>
    </form>
  `,
  styles: `
    .sheet {
      display: block;
      padding: var(--app-space-2);
    }
    h2 {
      margin: var(--app-space-1) var(--app-space-1) 0;
      font-size: 22px;
      font-weight: 700;
    }
    ion-list {
      margin-inline: 0;
    }
    .hint,
    .field-error {
      margin: 4px var(--app-space-2) var(--app-space-1);
      font-size: 13px;
    }
    .hint {
      color: var(--app-muted);
    }
    .field-error {
      color: var(--ion-color-danger);
    }
  `,
})
export class EditProfileModalComponent {
  protected readonly facade = inject(ProfileFacade);
  private readonly modals = inject(ModalController);
  private readonly profile = this.facade.profile();

  protected readonly email = this.profile?.email ?? '';
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.profile?.name ?? '', nameRule],
    phone: [this.profile?.phone ?? '', phoneRule],
  });
  private readonly serverErrors = signal<Partial<Record<ProfileField, string>>>({});
  protected readonly saveError = signal<string | null>(null);

  constructor() {
    // A server error belongs to the value it was given for: editing the field clears it.
    for (const field of ['name', 'phone'] as const) {
      this.form.controls[field].valueChanges.subscribe(() =>
        this.serverErrors.update(({ [field]: _, ...rest }) => rest),
      );
    }
  }

  /** The client rule once the field was edited, or what the server said about it. */
  protected errorOf(field: ProfileField): string | null {
    const control = this.form.controls[field];
    if (control.invalid && (control.dirty || control.touched)) {
      return field === 'name' ? NAME_ERROR : PHONE_ERROR;
    }
    return this.serverErrors()[field] ?? null;
  }

  /** Something changed (trimmed, blank phone = none), the form is valid and nothing is being saved. */
  protected canSave(): boolean {
    const { name, phone } = this.form.getRawValue();
    const changed =
      name.trim() !== (this.profile?.name ?? '') || (phone.trim() || null) !== (this.profile?.phone ?? null);
    return changed && this.form.valid && !this.facade.saving();
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }
    this.saveError.set(null);
    const result = await this.facade.updateProfile(this.form.getRawValue());
    if (result.saved) {
      await this.modals.dismiss(null, 'saved');
      return;
    }
    this.serverErrors.set(result.fieldErrors);
    this.saveError.set(result.error);
  }

  protected cancel(): void {
    void this.modals.dismiss(null, 'cancel');
  }
}
