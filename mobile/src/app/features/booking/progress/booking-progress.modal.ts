import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { IonButton, IonItem, IonList, IonListHeader, IonRadio, IonRadioGroup } from '@ionic/angular';

import { BankAnimationComponent } from '../../../shared/payment/bank-animation.component';
import { cardLabel } from '../../../shared/payment/card-label';
import { BRAND_MARK_PATHS } from '../../../shared/ui/brand-mark.component';
import { formatDay, formatPrice } from '../../../shared/util/format';
import { lineLabel } from '../booking-group';
import type { BookingProgressSession } from './booking-progress.service';

/**
 * Presentation of one checkout (any number of courts): confirm, booking, charging, then the outcome. Styles of the
 * ball animation, the marks and the sheet live in global.scss (component style budget).
 */
@Component({
  selector: 'app-booking-progress-modal',
  imports: [NgTemplateOutlet, IonButton, IonList, IonListHeader, IonItem, IonRadioGroup, IonRadio, BankAnimationComponent],
  template: `
    <div class="sheet" aria-live="polite">
      @switch (session().phase()) {
        @case ('confirm') {
          <div class="phase">
            <ng-container [ngTemplateOutlet]="ball" />
            <h2 data-testid="title">Confirma tu reserva</h2>
            <p class="date" data-testid="date">{{ day() }}</p>
            <ul class="lines">
              @for (line of courtLines(); track line) {
                <li data-testid="court-line">{{ line }}</li>
              }
            </ul>
            <p class="payment" data-testid="payment-line">{{ paymentLine() }}</p>
            @if (session().moneyDue) {
              @if (methods().length) {
                <ion-list class="card-options" data-testid="card-options" [class.attention]="session().pickCard()">
                  <ion-list-header>Tarjeta</ion-list-header>
                  <ion-radio-group [value]="session().method()?.id" (ionChange)="session().selectCard($event.detail.value)">
                    @for (method of methods(); track method.id) {
                      <ion-item>
                        <ion-radio data-testid="card-option" [value]="method.id">
                          {{ label(method) }}
                          @if (method.default) {
                            <span class="default">Predeterminada</span>
                          }
                        </ion-radio>
                      </ion-item>
                    }
                  </ion-radio-group>
                </ion-list>
              } @else {
                <p class="message">Añade una tarjeta en Monedero para pagar el importe.</p>
              }
            }
            <ion-button
              expand="block"
              data-testid="confirm"
              [disabled]="!session().canConfirm()"
              (click)="session().confirm()"
            >
              Confirmar reserva
            </ion-button>
            <ion-button expand="block" fill="clear" color="medium" data-testid="cancel" (click)="session().cancel()">
              Cancelar
            </ion-button>
          </div>
        }
        @case ('booking') {
          <div class="phase">
            <ng-container [ngTemplateOutlet]="ball" />
            <h2 data-testid="title">{{ several() ? 'Reservando tus pistas…' : 'Reservando tu pista…' }}</h2>
            <p class="date">{{ day() }}</p>
          </div>
        }
        @case ('charging') {
          <div class="phase">
            <app-bank-animation [amount]="session().request.payment.cardAmount" [card]="label(session().method())" />
          </div>
        }
        @case ('success') {
          <div class="phase">
            <svg class="mark success" data-testid="check" viewBox="0 0 52 52" aria-hidden="true">
              <circle class="mark-circle" cx="26" cy="26" r="24" />
              <path class="mark-path" d="M15 27 l7 7 l15 -16" />
            </svg>
            <h2 data-testid="title">{{ several() ? '¡Pistas reservadas!' : '¡Pista reservada!' }}</h2>
            <p class="date">{{ day() }}</p>
            <ng-container [ngTemplateOutlet]="results" />
            <ion-button expand="block" data-testid="accept" (click)="session().accept()">Aceptar</ion-button>
          </div>
        }
        @case ('partial') {
          <div class="phase">
            <ng-container [ngTemplateOutlet]="ball" [ngTemplateOutletContext]="{ dropped: true }" />
            <h2 data-testid="title">Reservadas {{ bookedCount() }} de {{ rows().length }} pistas</h2>
            <p class="date">{{ day() }}</p>
            <ng-container [ngTemplateOutlet]="results" />
            <ion-button expand="block" data-testid="my-bookings" (click)="session().myBookings()">
              Ver mis reservas
            </ion-button>
            <ion-button expand="block" fill="clear" color="medium" data-testid="close" (click)="session().close()">
              Cerrar
            </ion-button>
          </div>
        }
        @case ('declined') {
          <div class="phase">
            <svg class="mark danger" data-testid="cross" viewBox="0 0 52 52" aria-hidden="true">
              <circle class="mark-circle" cx="26" cy="26" r="24" />
              <path class="mark-path" d="M18 18 l16 16 M34 18 l-16 16" />
            </svg>
            <h2 data-testid="title">Pago rechazado</h2>
            <p class="message" data-testid="message">{{ session().message() }}</p>
            <ion-button expand="block" data-testid="change-card" (click)="session().changeCard()">
              Cambiar tarjeta
            </ion-button>
            <ion-button expand="block" fill="clear" color="medium" data-testid="close" (click)="session().close()">
              Cerrar
            </ion-button>
          </div>
        }
        @case ('error') {
          <div class="phase">
            <svg class="mark warning" data-testid="warning" viewBox="0 0 52 52" aria-hidden="true">
              <circle class="mark-circle" cx="26" cy="26" r="24" />
              <path class="mark-path" d="M26 14 v16 M26 37 v1" />
            </svg>
            <h2 data-testid="title">No se pudo completar la reserva</h2>
            <p class="message" data-testid="message">{{ session().message() }}</p>
            <ion-button expand="block" data-testid="retry" (click)="session().retry()">Reintentar</ion-button>
            <ion-button expand="block" fill="clear" color="medium" data-testid="close" (click)="session().close()">
              Cerrar
            </ion-button>
          </div>
        }
        @case ('rejected') {
          <div class="phase">
            <svg class="mark danger" data-testid="cross" viewBox="0 0 52 52" aria-hidden="true">
              <circle class="mark-circle" cx="26" cy="26" r="24" />
              <path class="mark-path" d="M18 18 l16 16 M34 18 l-16 16" />
            </svg>
            <h2 data-testid="title">{{ session().taken() ? 'Pista ocupada' : 'No se pudo reservar' }}</h2>
            <p class="message" data-testid="message">{{ session().message() }}</p>
            <ion-button expand="block" data-testid="search-again" (click)="session().searchAgain()">
              Volver a buscar
            </ion-button>
            <ion-button expand="block" fill="clear" color="medium" data-testid="close" (click)="session().close()">
              Cerrar
            </ion-button>
          </div>
        }
      }
    </div>

    <ng-template #ball let-dropped="dropped">
      <svg
        class="ball-scene"
        data-testid="ball-animation"
        viewBox="0 0 120 120"
        aria-hidden="true"
        [class.dropped]="dropped"
      >
        <ellipse class="ball-shadow" cx="60" cy="97" rx="15" ry="2.5" />
        <g class="ball">
          <g transform="translate(44 64) scale(0.0625)">
            <circle class="ball-fill" cx="256" cy="256" r="208" />
            <g class="ball-seams">
              <circle cx="256" cy="256" r="208" />
              <path [attr.d]="seams" />
            </g>
          </g>
        </g>
        <rect class="ball-base" x="22" y="96" width="76" height="14" rx="5" />
        <rect class="ball-base-bar" x="22" y="106" width="76" height="4" rx="2" />
      </svg>
    </ng-template>

    <ng-template #results>
      <ul class="results">
        @for (row of rows(); track row.courtId) {
          <li data-testid="result-line" [class.ok]="row.ok">
            <span class="tick" aria-hidden="true">{{ row.ok ? '✓' : '✗' }}</span>
            <span class="court">{{ row.name }}</span>
            <span class="detail">{{ row.detail }}</span>
          </li>
        }
      </ul>
      @if (paid(); as paid) {
        <p class="paid" data-testid="paid">Pagado: {{ paid }}</p>
      }
    </ng-template>
  `,
})
export class BookingProgressModalComponent {
  readonly session = input.required<BookingProgressSession>();

  protected readonly seams = BRAND_MARK_PATHS.seams;
  protected readonly label = cardLabel;

  private readonly request = computed(() => this.session().request);
  protected readonly several = computed(() => this.request().courts.length > 1);
  protected readonly day = computed(() => formatDay(this.request().date));
  protected readonly methods = computed(() => this.request().methods ?? []);

  /** `PC-01 · 18:00–19:00 · 14,00 €`. */
  protected readonly courtLines = computed(() =>
    this.request().courts.map(
      ({ name, slots, price }) => `${name} · ${slots[0].start}–${slots[slots.length - 1].end} · ${formatPrice(price)}`,
    ),
  );

  /** `1 crédito` / `1 crédito + 14,00 € con tarjeta Visa •••• 4242` / `28,00 € con tarjeta Visa •••• 4242`. */
  protected readonly paymentLine = computed(() => {
    const { credits, cardAmount } = this.request().payment;
    const split = lineLabel({ credits, amount: cardAmount });
    const card = cardAmount > 0 ? cardLabel(this.session().method()) : null;
    return card ? `${split} ${card}` : split;
  });

  protected readonly rows = computed(() =>
    (this.session().outcome()?.results ?? []).map(({ courtId, booking, reason }) => ({
      courtId,
      ok: booking !== null,
      name: booking?.courtName ?? this.request().courts.find((court) => court.id === courtId)?.name ?? `Pista ${courtId}`,
      detail: booking
        ? lineLabel({ credits: booking.payment?.creditsUsed ?? 0, amount: booking.payment?.amountCharged ?? 0 })
        : reason,
    })),
  );
  protected readonly bookedCount = computed(() => this.rows().filter((row) => row.ok).length);

  /** What was actually paid, shown only when money was charged. */
  protected readonly paid = computed(() => {
    const outcome = this.session().outcome();
    return outcome && outcome.amountCharged > 0
      ? lineLabel({ credits: outcome.creditsUsed, amount: outcome.amountCharged })
      : null;
  });
}
