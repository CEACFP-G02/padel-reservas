import { Component } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { calendarOutline, personOutline, walletOutline } from 'ionicons/icons';

import { BrandMarkComponent } from './brand-mark.component';

/** Authenticated layout: bottom tabs Reservar · Mis reservas · Monedero · Perfil. */
@Component({
  selector: 'app-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel, BrandMarkComponent],
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="availability">
          <app-brand-mark class="tab-mark" [size]="24" />
          <ion-label>Reservar</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="bookings">
          <ion-icon name="calendar-outline" />
          <ion-label>Mis reservas</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="wallet">
          <ion-icon name="wallet-outline" />
          <ion-label>Monedero</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="profile">
          <ion-icon name="person-outline" />
          <ion-label>Perfil</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
  styles: `
    .tab-mark {
      margin-bottom: 2px;
    }
  `,
})
export class TabsPage {
  constructor() {
    addIcons({ calendarOutline, walletOutline, personOutline });
  }
}
