import { Component, computed, inject, input } from '@angular/core';
import {
  IonButton,
  IonContent,
  IonIcon,
  ModalController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  checkmarkCircle,
  closeCircle,
  alertCircleOutline,
  checkmarkDoneCircleOutline,
} from 'ionicons/icons';

import { IsoDate, TimeRange } from '../../../shared/models';
import { formatDay } from '../../../shared/util/format';
import { CourtFacade } from '../../court/court.facade';
import { lineLabel } from '../booking-group';
import { BookingGroupOutcome } from '../booking.facade';

addIcons({
  checkmarkCircle,
  closeCircle,
  alertCircleOutline,
  checkmarkDoneCircleOutline,
});

/**
 * Result of booking several courts at once: each court booked (with how it was paid, from the booking's `payment`)
 * or not (with the reason). Dismisses with role `my-bookings` or `close`.
 */
@Component({
  selector: 'app-booking-group-result-modal',
  imports: [IonContent, IonButton, IonIcon],
  template: `
    <ion-content class="ion-padding">
      <div class="result" [class.partial]="partial()" aria-live="polite">
        <ion-icon
          class="result-icon"
          aria-hidden="true"
          [name]="
            partial() ? 'alert-circle-outline' : 'checkmark-done-circle-outline'
          "
        />
        <h2 data-testid="group-title">{{ title() }}</h2>
        <p class="when" data-testid="group-when">{{ when() }}</p>

        <ul class="results">
          @for (row of rows(); track row.courtId) {
            <li data-testid="group-result" [class.ok]="row.ok">
              <ion-icon
                aria-hidden="true"
                [name]="row.ok ? 'checkmark-circle' : 'close-circle'"
              />
              <span class="court">{{ row.label }}</span>
              <span class="detail">{{ row.detail }}</span>
            </li>
          }
        </ul>

        <p class="paid" data-testid="group-paid">Pagado: {{ paid() }}</p>

        <ion-button
          expand="block"
          data-testid="my-bookings"
          (click)="close('my-bookings')"
          >Ver mis reservas</ion-button
        >
        <ion-button
          expand="block"
          fill="clear"
          data-testid="close-result"
          (click)="close('close')"
          >Cerrar</ion-button
        >
      </div>
    </ion-content>
  `,
  styles: `
    .result {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      text-align: center;
    }
    .result-icon {
      align-self: center;
      margin-top: var(--app-space-2);
      color: var(--ion-color-success);
      font-size: 64px;
    }
    .partial .result-icon {
      color: var(--ion-color-warning);
    }
    h2 {
      margin: 8px 0 4px;
      font-size: 22px;
      font-weight: 700;
    }
    .when,
    .paid {
      margin: 0 0 var(--app-space-2);
      color: var(--app-muted);
    }
    .results {
      margin: 0 0 var(--app-space-2);
      padding: 0;
      border: 1px solid var(--app-border);
      border-radius: var(--app-radius);
      background: var(--app-surface);
      list-style: none;
      text-align: start;
    }
    li {
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 12px;
      padding: 12px var(--app-space-2);
      border-bottom: 1px solid var(--app-border);
    }
    li:last-child {
      border-bottom: 0;
    }
    li ion-icon {
      color: var(--ion-color-danger);
      font-size: 22px;
    }
    li.ok ion-icon {
      color: var(--ion-color-success);
    }
    .court {
      font-weight: 600;
    }
    .detail {
      color: var(--app-muted);
      font-size: 14px;
    }
  `,
})
export class BookingGroupResultModalComponent {
  private readonly modal = inject(ModalController);
  private readonly courts = inject(CourtFacade);

  readonly date = input.required<IsoDate>();
  readonly slot = input.required<TimeRange>();
  readonly outcome = input.required<BookingGroupOutcome>();

  protected readonly partial = computed(
    () => this.outcome().booked.length < this.outcome().results.length,
  );
  protected readonly title = computed(() => {
    const { booked, results } = this.outcome();
    return this.partial()
      ? `Reservadas ${booked.length} de ${results.length} pistas`
      : 'Reservas confirmadas';
  });
  protected readonly when = computed(
    () =>
      `${formatDay(this.date())} · ${this.slot().start} – ${this.slot().end}`,
  );
  protected readonly rows = computed(() =>
    this.outcome().results.map(({ courtId, booking, reason }) => ({
      courtId,
      ok: booking !== null,
      label:
        booking?.courtName ??
        this.courts.courts().find((court) => court.id === courtId)?.name ??
        `Pista ${courtId}`,
      detail: booking
        ? lineLabel({
            credits: booking.payment?.creditsUsed ?? 0,
            amount: booking.payment?.amountCharged ?? 0,
          })
        : reason,
    })),
  );
  /** What was actually paid, from the bookings' `payment`. */
  protected readonly paid = computed(() =>
    lineLabel({
      credits: this.outcome().creditsUsed,
      amount: this.outcome().amountCharged,
    }),
  );

  protected close(role: 'my-bookings' | 'close'): void {
    void this.modal.dismiss(null, role);
  }
}
