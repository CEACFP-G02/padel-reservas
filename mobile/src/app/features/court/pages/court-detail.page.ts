import { Component, computed, effect, inject, input, numberAttribute, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonSkeletonText,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, searchOutline, timeOutline } from 'ionicons/icons';

import { courtKind, priceTag, weeklyHours } from '../court-schedule';
import { CourtFacade } from '../court.facade';
import { BrandMarkComponent } from '../../../shared/ui/brand-mark.component';

addIcons({ alertCircleOutline, searchOutline, timeOutline });

/** CLIENT: one court — kind, price per slot and weekly opening hours. */
@Component({
  selector: 'app-court-detail',
  imports: [BrandMarkComponent, 
    RouterLink,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonButton,
    IonTitle,
    IonContent,
    IonIcon,
    IonText,
    IonSkeletonText,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/availability/courts" /></ion-buttons>
        <ion-title>Pista</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <div class="page">
        @if (facade.selected(); as court) {
          <section class="hero">
            <span class="hero-icon"><app-brand-mark [size]="26" /></span>
            <div>
              <h1 data-testid="name">{{ court.name }}</h1>
              <p data-testid="kind">{{ kind(court) }}</p>
            </div>
          </section>

          @if (facade.selectedSchedule(); as schedule) {
            <p class="price-chip" data-testid="price">{{ price(schedule) }}</p>
            <h2 class="section-title">Horario semanal</h2>
            <ul class="hours">
              @for (row of hours(); track row.day) {
                <li data-testid="hours-row" [class.closed]="row.closed">
                  <span class="day">{{ row.day }}</span>
                  <span class="ranges">{{ row.hours }}</span>
                </li>
              }
            </ul>
          } @else if (!facade.loading()) {
            <div class="state-info" data-testid="no-schedule"><p>Esta pista todavía no tiene horario.</p></div>
          }

          <ion-button expand="block" data-testid="see-availability" routerLink="/tabs/availability">
            <ion-icon slot="start" name="search-outline" aria-hidden="true" />
            Ver disponibilidad
          </ion-button>
        } @else if (facade.notFound()) {
          <div class="not-found" data-testid="not-found">
            <app-brand-mark class="not-found-mark" [size]="40" />
            <h1>Pista no encontrada</h1>
            <p>Puede que ya no esté disponible.</p>
            <ion-button fill="outline" routerLink="/tabs/availability/courts">Ver todas las pistas</ion-button>
          </div>
        } @else if (facade.error(); as error) {
          <div class="state-error" role="alert" data-testid="load-error">
            <ion-icon name="alert-circle-outline" aria-hidden="true" />
            <ion-text><p>{{ error }}</p></ion-text>
            <ion-button fill="clear" size="small" data-testid="retry" (click)="load()">Reintentar</ion-button>
          </div>
        } @else {
          <div aria-hidden="true">
            <ion-skeleton-text data-testid="skeleton" [animated]="true" class="skeleton-title" />
            <ion-skeleton-text data-testid="skeleton" [animated]="true" class="skeleton-block" />
          </div>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .hero {
      display: flex;
      align-items: center;
      gap: var(--app-space-2);
      padding: var(--app-space-2);
      border-radius: var(--app-radius);
      background: var(--ion-color-primary);
      color: var(--ion-color-primary-contrast);
      box-shadow: var(--app-shadow);
    }
    .hero h1,
    .hero p {
      margin: 0;
    }
    .hero h1 {
      font-size: 22px;
      font-weight: 800;
    }
    .hero p {
      opacity: 0.85;
    }
    .hero-icon {
      display: grid;
      place-items: center;
      width: 52px;
      height: 52px;
      border-radius: var(--app-radius-sm);
      background: rgb(255 255 255 / 0.15);
      box-shadow: inset 0 -3px 0 var(--ion-color-secondary);
      font-size: 26px;
    }
    .price-chip {
      display: inline-block;
      margin: var(--app-space-2) 0 0;
      padding: 4px 12px;
      border-radius: 999px;
      background: var(--app-accent-soft);
      color: var(--app-on-accent-soft);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .hours {
      margin: 0 0 var(--app-space-2);
      padding: 4px var(--app-space-2);
      border: 1px solid var(--app-border);
      border-radius: var(--app-radius);
      background: var(--app-surface);
      list-style: none;
    }
    .hours li {
      display: flex;
      gap: var(--app-space-2);
      padding: 8px 0;
      font-variant-numeric: tabular-nums;
    }
    .hours li + li {
      border-top: 1px solid var(--app-border);
    }
    .day {
      width: 40px;
      font-weight: 700;
    }
    .hours li.closed {
      color: var(--app-muted);
    }
    .state-error ion-button {
      margin-inline-start: auto;
    }
    .not-found {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--app-space-1);
      padding: var(--app-space-4) 0;
      text-align: center;
    }
    .not-found-mark {
      color: var(--app-muted);
    }
    .not-found h1,
    .not-found p {
      margin: 0;
    }
    .skeleton-title {
      width: 60%;
      height: 28px;
    }
    .skeleton-block {
      height: 220px;
      border-radius: var(--app-radius);
    }
  `,
})
export class CourtDetailPage {
  protected readonly facade = inject(CourtFacade);
  readonly id = input.required({ transform: numberAttribute });

  protected readonly kind = courtKind;
  protected readonly price = priceTag;
  protected readonly hours = computed(() => {
    const schedule = this.facade.selectedSchedule();
    return schedule ? weeklyHours(schedule) : [];
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.facade.getCourt(id));
    });
  }

  protected load(): void {
    void this.facade.getCourt(this.id());
  }
}
