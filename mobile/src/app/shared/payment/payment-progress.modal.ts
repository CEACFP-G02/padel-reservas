import { Component, computed, input } from '@angular/core';
import { IonButton } from '@ionic/angular';

import { BankAnimationComponent } from './bank-animation.component';
import { cardLabel } from './card-label';

import { formatPrice } from '../util/format';
import type { PaymentCard, PaymentPhase } from './payment-progress.service';

/** What the modal needs from a {@link PaymentSession}. */
export interface PaymentProgressView {
  phase: () => PaymentPhase;
  message: () => string | null;
  accept(): void;
  changeCard(): void;
  retry(): void;
  close(): void;
}


/** Presentation of one money payment: contacting the bank, then paid, declined or failed. */
@Component({
  selector: 'app-payment-progress-modal',
  imports: [IonButton, BankAnimationComponent],
  template: `
    <div class="sheet" aria-live="polite">
      @switch (session().phase()) {
        @case ('contacting') {
          <div class="phase">
            <app-bank-animation [amount]="amount()" [card]="cardLabel()" />
          </div>
        }
        @case ('success') {
          <div class="phase">
            <svg class="mark success" data-testid="check" viewBox="0 0 52 52" aria-hidden="true">
              <circle class="mark-circle" cx="26" cy="26" r="24" />
              <path class="mark-path" d="M15 27 l7 7 l15 -16" />
            </svg>
            <h2 data-testid="title">Pago realizado</h2>
            <p class="amount big" data-testid="amount">{{ amountLabel() }}</p>
            <ion-button expand="block" data-testid="accept" (click)="session().accept()">Aceptar</ion-button>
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
            <h2 data-testid="title">No se pudo completar el pago</h2>
            <p class="message" data-testid="message">{{ session().message() }}</p>
            <ion-button expand="block" data-testid="retry" (click)="session().retry()">Reintentar</ion-button>
            <ion-button expand="block" fill="clear" color="medium" data-testid="close" (click)="session().close()">
              Cerrar
            </ion-button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .sheet {
      padding: var(--app-space-4) var(--app-space-3) var(--app-space-3);
      text-align: center;
    }
    .phase {
      display: flex;
      flex-direction: column;
      align-items: center;
      animation: payment-fade-in 250ms ease-out;
    }
    .phase ion-button {
      align-self: stretch;
    }
    h2 {
      margin: var(--app-space-2) 0 var(--app-space-1);
      font-size: 20px;
      font-weight: 800;
    }
    .detail,
    .message {
      margin: 0 0 var(--app-space-2);
      color: var(--app-muted);
    }
    .amount {
      color: var(--ion-text-color);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .amount.big {
      margin: 0 0 var(--app-space-3);
      color: var(--ion-color-primary);
      font-size: 28px;
    }
    @media (prefers-reduced-motion: reduce) {
      .phase {
        animation: none;
      }
    }
  `,
})
export class PaymentProgressModalComponent {
  readonly session = input.required<PaymentProgressView>();
  readonly amount = input.required<number>();
  readonly method = input<PaymentCard | null>(null);

  protected readonly amountLabel = computed(() => formatPrice(this.amount()));
  protected readonly cardLabel = computed(() => cardLabel(this.method()));
}
