import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonList,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline } from 'ionicons/icons';

import { AuthFacade } from '../../../core/auth/auth.facade';
import { ClubFacade } from '../../../core/club/club.facade';
addIcons({ alertCircleOutline });
import { RegisterRequest } from '../../../shared/models';
import { BrandMarkComponent } from '../../../shared/ui/brand-mark.component';

/** Client self sign-up (always a CLIENT account), then logged in: page → AuthFacade (core) → AuthApi. */
@Component({
  selector: 'app-register',
  imports: [BrandMarkComponent, ReactiveFormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonList, IonItem, IonInput, IonSelect, IonSelectOption, IonButton, IonText, IonIcon],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/login" /></ion-buttons>
        <ion-title>Crear cuenta</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding auth-content">
      <div class="auth-form">
        <div class="app-brand">
          <span class="app-brand-badge"><app-brand-mark [size]="34" /></span>
          <p class="app-brand-name">Pádel <strong>Reservas</strong></p>
        </div>
      <form [formGroup]="form" (ngSubmit)="submit()">
        <ion-list inset="true">
          <ion-item><ion-input label="Nombre" labelPlacement="stacked" autocomplete="name" formControlName="name" /></ion-item>
          <ion-item><ion-input label="Email" labelPlacement="stacked" type="email" autocomplete="email" formControlName="email" /></ion-item>
          <ion-item><ion-input label="Contraseña" labelPlacement="stacked" type="password" autocomplete="new-password" formControlName="password" /></ion-item>
          <ion-item><ion-input label="Teléfono (opcional)" labelPlacement="stacked" type="tel" autocomplete="tel" formControlName="phone" /></ion-item>
          <ion-item>
            <ion-select label="Club" labelPlacement="stacked" placeholder="Elige tu club" formControlName="clubId" data-testid="club">
              @for (club of clubs.publicClubs(); track club.id) {
                <ion-select-option [value]="club.id">{{ club.name }}</ion-select-option>
              }
            </ion-select>
          </ion-item>
        </ion-list>
        @if (clubs.error(); as message) {
          <div class="state-error">
            <ion-icon name="alert-circle-outline" aria-hidden="true" />
            <ion-text><p data-testid="clubs-error">{{ message }}</p></ion-text>
            <ion-button fill="clear" size="small" data-testid="clubs-retry" (click)="loadClubs()">Reintentar</ion-button>
          </div>
        }
        @if (error(); as message) {
          <div class="state-error">
            <ion-icon name="alert-circle-outline" aria-hidden="true" />
            <ion-text><p role="alert" data-testid="register-error">{{ message }}</p></ion-text>
          </div>
        }
        <ion-button expand="block" type="submit" [disabled]="form.invalid || submitting()">Registrarme</ion-button>
      </form>
      </div>
    </ion-content>
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthFacade);
  private readonly router = inject(Router);
  protected readonly clubs = inject(ClubFacade);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    phone: [''],
    clubId: [null as number | null, Validators.required],
  });

  constructor() {
    void this.loadClubs();
  }

  protected loadClubs(): Promise<void> {
    return this.clubs.listPublicClubs();
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.submitting.set(true);
    this.error.set(null);
    const { name, email, password, phone, clubId } = this.form.getRawValue();
    const request: RegisterRequest = { name: name.trim(), email: email.trim(), password, clubId: clubId! };
    if (phone.trim()) request.phone = phone.trim();
    try {
      await this.auth.register(request);
      await this.router.navigateByUrl('/tabs/availability');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo crear la cuenta');
      await this.refreshClubs();
    } finally {
      this.submitting.set(false);
    }
  }

  /** The chosen club may have closed meanwhile (404): offer the current list and drop a choice that is gone. */
  private async refreshClubs(): Promise<void> {
    await this.loadClubs();
    const chosen = this.form.controls.clubId.value;
    if (!this.clubs.publicClubs().some((club) => club.id === chosen)) {
      this.form.controls.clubId.setValue(null);
    }
  }
}
