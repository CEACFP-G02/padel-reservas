import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { IonButton } from '@ionic/angular';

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

const BRANDS: Record<string, string> = { VISA: 'Visa', MASTERCARD: 'Mastercard', AMEX: 'Amex' };
const STEPS = ['Verificando tarjeta…', 'Autorizando el pago…'];
const STEP_MS = 1200;

/** Presentation of one money payment: contacting the bank, then paid, declined or failed. */
@Component({
  selector: 'app-payment-progress-modal',
  imports: [IonButton],
  template: `
    <div class="sheet" aria-live="polite">
      @switch (session().phase()) {
        @case ('contacting') {
          <div class="phase">
            <div class="bank" data-testid="bank-animation" aria-hidden="true">
              <span class="ring"></span>
              <span class="ring delayed"></span>
              <span class="card-shape"><span class="chip"></span><span class="stripe"></span></span>
            </div>
            <h2 data-testid="title">Contactando con tu banco…</h2>
            <p class="detail">
              @if (cardLabel(); as card) {
                <span data-testid="card">{{ card }}</span> ·
              }
              <span data-testid="amount" class="amount">{{ amountLabel() }}</span>
            </p>
            <p class="step" data-testid="step">
              <span class="spinner" aria-hidden="true"></span>{{ step() }}
            </p>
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
    .step {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      color: var(--ion-color-primary);
      font-weight: 600;
    }
    .spinner {
      width: 14px;
      height: 14px;
      border: 2px solid var(--app-primary-soft);
      border-top-color: var(--ion-color-primary);
      border-radius: 50%;
      animation: payment-spin 800ms linear infinite;
    }

    .bank {
      position: relative;
      display: grid;
      place-items: center;
      width: 112px;
      height: 112px;
    }
    .ring {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background: var(--app-primary-soft);
      animation: payment-pulse 1600ms ease-out infinite;
    }
    .ring.delayed {
      animation-delay: 800ms;
    }
    .card-shape {
      position: relative;
      width: 64px;
      height: 42px;
      border-radius: 7px;
      background: linear-gradient(135deg, var(--ion-color-primary), var(--ion-color-primary-shade));
      box-shadow: var(--app-shadow-lg);
      animation: payment-slide 1600ms ease-in-out infinite;
    }
    .chip {
      position: absolute;
      top: 10px;
      left: 9px;
      width: 13px;
      height: 10px;
      border-radius: 2px;
      background: var(--ion-color-secondary);
    }
    .stripe {
      position: absolute;
      right: 8px;
      bottom: 9px;
      left: 9px;
      height: 4px;
      border-radius: 2px;
      background: rgb(255 255 255 / 0.45);
    }

    @media (prefers-reduced-motion: reduce) {
      .phase,
      .ring,
      .card-shape,
      .spinner {
        animation: none;
      }
      .ring.delayed {
        display: none;
      }
    }
  `,
})
export class PaymentProgressModalComponent {
  readonly session = input.required<PaymentProgressView>();
  readonly amount = input.required<number>();
  readonly method = input<PaymentCard | null>(null);

  protected readonly amountLabel = computed(() => formatPrice(this.amount()));
  protected readonly cardLabel = computed(() => {
    const method = this.method();
    return method ? `${BRANDS[method.brand] ?? 'Tarjeta'} •••• ${method.last4}` : null;
  });

  private readonly stepIndex = signal(0);
  protected readonly step = computed(() => STEPS[this.stepIndex() % STEPS.length]);

  constructor() {
    const timer = setInterval(() => this.stepIndex.update((i) => i + 1), STEP_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
