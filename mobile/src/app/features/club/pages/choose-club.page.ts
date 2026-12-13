import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, chevronForwardOutline } from 'ionicons/icons';

import { AuthFacade } from '../../../core/auth/auth.facade';
import { ClubFacade } from '../../../core/club/club.facade';

addIcons({ alertCircleOutline, chevronForwardOutline });

const HOME = '/tabs/availability';

/**
 * Where clubGuard sends a client without an active club: pick one of theirs, or join one if they have none. A client
 * whose only club becomes active on loading goes straight on.
 */
@Component({
  selector: 'app-choose-club',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonList, IonItem, IonLabel, IonIcon, IonText, IonButton, IonSpinner],
  template: `
    <ion-header>
      <ion-toolbar><ion-title>Elige tu club</ion-title></ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <div class="page">
        @if (clubs.clubs().length) {
          <p>¿En qué club quieres reservar? Puedes cambiarlo cuando quieras desde Perfil.</p>
          <ion-list inset="true">
            @for (club of clubs.clubs(); track club.id) {
              <ion-item button detail="true" [attr.data-testid]="'club-' + club.id" (click)="choose(club.id)">
                <ion-label>{{ club.name }}</ion-label>
              </ion-item>
            }
          </ion-list>
        } @else if (clubs.loading()) {
          <div class="ion-text-center"><ion-spinner aria-label="Cargando" /></div>
        } @else if (clubs.joinable().length) {
          <p data-testid="no-clubs">Aún no perteneces a ningún club. Únete a uno para empezar a reservar.</p>
          <ion-list inset="true">
            @for (club of clubs.joinable(); track club.id) {
              <ion-item button detail="true" [attr.data-testid]="'join-' + club.id" (click)="join(club.id)">
                <ion-label>Unirme a {{ club.name }}</ion-label>
              </ion-item>
            }
          </ion-list>
        }
        @if (clubs.error(); as error) {
          <div class="state-error" role="alert" data-testid="load-error">
            <ion-icon name="alert-circle-outline" aria-hidden="true" />
            <ion-text><p>{{ error }}</p></ion-text>
            <ion-button fill="clear" size="small" data-testid="retry" (click)="start()">Reintentar</ion-button>
          </div>
        }
        <ion-button expand="block" fill="outline" color="medium" data-testid="logout" (click)="auth.logout()">
          Cerrar sesión
        </ion-button>
      </div>
    </ion-content>
  `,
})
export class ChooseClubPage {
  protected readonly clubs = inject(ClubFacade);
  protected readonly auth = inject(AuthFacade);
  private readonly router = inject(Router);

  constructor() {
    void this.start();
  }

  protected async start(): Promise<void> {
    await this.clubs.loadMyClubs();
    if (this.clubs.activeClubId() !== null) {
      await this.router.navigateByUrl(HOME);
    } else if (!this.clubs.clubs().length) {
      await this.clubs.listPublicClubs();
    }
  }

  protected choose(id: number): void {
    this.clubs.select(id);
    void this.router.navigateByUrl(HOME);
  }

  protected async join(id: number): Promise<void> {
    if (await this.clubs.joinClub(id)) {
      await this.router.navigateByUrl(HOME);
    }
  }
}
