import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
  IonText,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline } from 'ionicons/icons';

import { trackActiveClub } from '../../../core/club/club-switch';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { courtKind, priceTag } from '../court-schedule';
import { CourtFacade } from '../court.facade';
import { BrandMarkComponent } from '../../../shared/ui/brand-mark.component';

addIcons({ alertCircleOutline });

/** CLIENT catalogue: the active courts, their kind and price per slot. */
@Component({
  selector: 'app-court-list',
  imports: [BrandMarkComponent, 
    RouterLink,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonButton,
    IonTitle,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonText,
    IonSkeletonText,
    EmptyStateComponent,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/availability" /></ion-buttons>
        <ion-title>Pistas</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <ion-refresher slot="fixed" (ionRefresh)="onRefresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      <div class="page">
        @if (facade.error(); as error) {
          <div class="state-error" role="alert" data-testid="load-error">
            <ion-icon name="alert-circle-outline" aria-hidden="true" />
            <ion-text><p>{{ error }}</p></ion-text>
            <ion-button fill="clear" size="small" data-testid="retry" (click)="retry()">Reintentar</ion-button>
          </div>
        }
        <ion-list class="cards" lines="none">
          @for (court of facade.courts(); track court.id) {
            <ion-item class="tap-card" data-testid="court" [routerLink]="[court.id]" detail>
              <span slot="start" class="court-icon"><app-brand-mark [size]="20" /></span>
              <ion-label>
                <h2>{{ court.name }}</h2>
                <p>{{ kind(court) }}</p>
                @if (facade.schedules()[court.id]; as schedule) {
                  <span class="price-chip" data-testid="price-chip">{{ price(schedule) }}</span>
                }
              </ion-label>
            </ion-item>
          } @empty {
            @if (facade.loading()) {
              @for (row of skeletons; track row) {
                <div class="skeleton-card" data-testid="skeleton" aria-hidden="true">
                  <ion-skeleton-text [animated]="true" class="line wide" />
                  <ion-skeleton-text [animated]="true" class="line" />
                </div>
              }
            } @else if (!facade.error()) {
              <app-empty-state data-testid="empty" icon="brand" message="No hay pistas disponibles." />
            }
          }
        </ion-list>
      </div>
    </ion-content>
  `,
  styles: `
    .court-icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      margin-inline-end: 12px;
      border-radius: var(--app-radius-sm);
      background: var(--app-primary-soft);
      color: var(--app-on-primary-soft);
      font-size: 20px;
    }
    .price-chip {
      display: inline-block;
      margin-top: 6px;
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--app-accent-soft);
      color: var(--app-on-accent-soft);
      font-size: 13px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .state-error ion-button {
      margin-inline-start: auto;
    }
    .skeleton-card {
      margin-bottom: var(--app-space-1);
      padding: 14px var(--app-space-2);
      border: 1px solid var(--app-border);
      border-radius: var(--app-radius);
      background: var(--app-surface);
    }
    .line {
      width: 45%;
      height: 12px;
    }
    .line.wide {
      width: 65%;
      height: 16px;
    }
  `,
})
export class CourtListPage {
  protected readonly facade = inject(CourtFacade);
  protected readonly skeletons = [1, 2, 3, 4];
  protected readonly kind = courtKind;
  protected readonly price = priceTag;

  private readonly clubChanged = trackActiveClub();

  constructor() {
    void this.facade.listCourts();
  }

  /** Ionic keeps the page alive: reload when the active club changed meanwhile. */
  ionViewWillEnter(): void {
    if (this.clubChanged()) {
      void this.facade.listCourts();
    }
  }

  protected retry(): void {
    void this.facade.refresh();
  }

  protected async onRefresh(event: Event): Promise<void> {
    await this.facade.refresh();
    (event as RefresherCustomEvent).detail.complete();
  }
}
