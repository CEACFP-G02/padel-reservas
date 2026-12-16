import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';

import { formatPrice } from '../util/format';

const STEPS = ['Verificando tarjeta…', 'Autorizando el pago…'];
const STEP_MS = 1200;

/** "Contactando con tu banco…": the bank visuals, the card and the amount, and a cycling step text. */
@Component({
  selector: 'app-bank-animation',
  template: `
    <div class="bank" data-testid="bank-animation" aria-hidden="true">
      <span class="ring"></span>
      <span class="ring delayed"></span>
      <span class="card-shape"><span class="chip"></span><span class="stripe"></span></span>
    </div>
    <h2 data-testid="title">Contactando con tu banco…</h2>
    <p class="detail">
      @if (card(); as card) {
        <span data-testid="card">{{ card }}</span> ·
      }
      <span data-testid="amount" class="amount">{{ amountLabel() }}</span>
    </p>
    <p class="step" data-testid="step">
      <span class="spinner" aria-hidden="true"></span>{{ step() }}
    </p>
  `,
  styles: `
    :host {
      display: contents;
    }
    h2 {
      margin: var(--app-space-2) 0 var(--app-space-1);
      font-size: 20px;
      font-weight: 800;
    }
    .detail {
      margin: 0 0 var(--app-space-2);
      color: var(--app-muted);
    }
    .amount {
      color: var(--ion-text-color);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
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
export class BankAnimationComponent {
  readonly amount = input.required<number>();
  readonly card = input<string | null>(null);

  protected readonly amountLabel = computed(() => formatPrice(this.amount()));
  private readonly stepIndex = signal(0);
  protected readonly step = computed(() => STEPS[this.stepIndex() % STEPS.length]);

  constructor() {
    const timer = setInterval(() => this.stepIndex.update((i) => i + 1), STEP_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
