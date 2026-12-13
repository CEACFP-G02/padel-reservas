import { Component, inject } from '@angular/core';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSelect,
  IonSelectOption,
  IonSkeletonText,
  IonText,
  IonTitle,
  IonToolbar,
  ModalController,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline } from 'ionicons/icons';

import { AuthFacade } from '../../../core/auth/auth.facade';
import { ClubFacade } from '../../../core/club/club.facade';
import { EditProfileModalComponent } from '../edit/edit-profile.modal';
import { ProfileFacade } from '../profile.facade';

addIcons({ alertCircleOutline });

/** The client's own profile, editable in a modal (name and phone), their clubs (switch, join), and sign out. */
@Component({
  selector: 'app-profile',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonSelect,
    IonSelectOption,
    IonButton,
    IonIcon,
    IonText,
    IonSkeletonText,
  ],
  template: `
    <ion-header>
      <ion-toolbar><ion-title>Perfil</ion-title></ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <div class="page">
        @if (facade.profile(); as profile) {
          <ion-list inset="true">
            <ion-item>
              <ion-label>Nombre</ion-label>
              <ion-note slot="end" data-testid="name">{{ profile.name }}</ion-note>
            </ion-item>
            <ion-item>
              <ion-label>Email</ion-label>
              <ion-note slot="end" data-testid="email">{{ profile.email }}</ion-note>
            </ion-item>
            <ion-item>
              <ion-label>Teléfono</ion-label>
              <ion-note slot="end" data-testid="phone">{{ profile.phone || 'Sin teléfono' }}</ion-note>
            </ion-item>
          </ion-list>
          <ion-button expand="block" fill="outline" data-testid="edit" (click)="edit()">Editar perfil</ion-button>
        } @else if (facade.error(); as error) {
          <div class="state-error" role="alert" data-testid="load-error">
            <ion-icon name="alert-circle-outline" aria-hidden="true" />
            <ion-text><p>{{ error }}</p></ion-text>
            <ion-button fill="clear" size="small" data-testid="retry" (click)="load()">Reintentar</ion-button>
          </div>
        } @else {
          <ion-list inset="true" aria-hidden="true">
            @for (row of [1, 2, 3]; track row) {
              <ion-item><ion-skeleton-text [animated]="true" /></ion-item>
            }
          </ion-list>
        }
        <ion-list inset="true">
          <ion-item>
            <ion-select
              label="Club"
              data-testid="club-select"
              [value]="clubs.activeClubId()"
              (ionChange)="switchClub($event.detail.value)"
            >
              @for (club of clubs.clubs(); track club.id) {
                <ion-select-option [value]="club.id">{{ club.name }}</ion-select-option>
              }
            </ion-select>
          </ion-item>
          @if (clubs.joinable().length) {
            <ion-item>
              <ion-select
                label="Unirme a otro club"
                placeholder="Elige un club"
                data-testid="join-select"
                [value]="null"
                (ionChange)="join($event.detail.value)"
              >
                @for (club of clubs.joinable(); track club.id) {
                  <ion-select-option [value]="club.id">{{ club.name }}</ion-select-option>
                }
              </ion-select>
            </ion-item>
          }
        </ion-list>
        <ion-button expand="block" fill="outline" color="medium" data-testid="logout" (click)="auth.logout()">
          Cerrar sesión
        </ion-button>
      </div>
    </ion-content>
  `,
  styles: `
    .state-error ion-button {
      margin-inline-start: auto;
    }
  `,
})
export class ProfilePage {
  protected readonly facade = inject(ProfileFacade);
  protected readonly auth = inject(AuthFacade);
  protected readonly clubs = inject(ClubFacade);
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);

  constructor() {
    this.load();
    void this.clubs.listPublicClubs();
  }

  protected load(): void {
    void this.facade.getCurrentUser();
  }

  /** The other tabs reload that club's data when entered. */
  protected switchClub(id: number | null): void {
    if (id !== null && id !== this.clubs.activeClubId()) {
      this.clubs.select(id);
    }
  }

  /** Joins a club the client is not in yet; the active club stays. */
  protected async join(id: number | null): Promise<void> {
    if (id === null) return;
    const name = this.clubs.joinable().find((club) => club.id === id)?.name;
    const joined = await this.clubs.joinClub(id);
    const toast = joined
      ? { message: `Te has unido a ${name}`, color: 'success' }
      : { message: this.clubs.error() ?? 'No se pudo unir al club.', color: 'danger' };
    await (await this.toasts.create({ ...toast, duration: 3000 })).present();
  }

  /** The modal saves through the facade, which updates this page and the session; here only the toast. */
  protected async edit(): Promise<void> {
    const modal = await this.modals.create({ component: EditProfileModalComponent, cssClass: 'edit-profile-modal' });
    await modal.present();
    const { role } = await modal.onDidDismiss();
    if (role === 'saved') {
      await (await this.toasts.create({ message: 'Perfil actualizado', color: 'success', duration: 3000 })).present();
    }
  }
}
