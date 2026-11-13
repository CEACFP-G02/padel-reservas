import { Injectable, inject, signal } from '@angular/core';
import { ModalController } from '@ionic/angular';

import { prefersReducedMotion } from '../ui/overlay-animations';
import { PaymentError } from './payment-error';
import { PaymentProgressModalComponent } from './payment-progress.modal';

/** The "contacting" phase lasts at least this long, so the bank step reads as one (shorter with reduced motion). */
export const MIN_CONTACT_MS = 2200;
export const MIN_CONTACT_REDUCED_MS = 600;

export type PaymentPhase = 'contacting' | 'success' | 'declined' | 'error';

export interface PaymentCard {
  brand: string;
  last4: string;
}

export interface PaymentRequest<T> {
  /** EUR charged to the card. */
  amount: number;
  method: PaymentCard | null;
  /** The real payment; rejects with a {@link PaymentError} to tell a declined card from other failures. */
  action: () => Promise<T>;
}

/**
 * - `success`: paid, `value` is the action's result;
 * - `declined`: card refused, the client chose another card ("Cambiar tarjeta");
 * - `dismissed`: card refused, the client closed;
 * - `error`: other failure, the client closed;
 * - `rejected`: refused before any charge, the modal closed by itself.
 */
export interface PaymentResult<T> {
  status: 'success' | 'declined' | 'dismissed' | 'error' | 'rejected';
  value?: T;
  message?: string;
}

const GENERIC_FAILURE = 'No se pudo completar el pago.';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** One payment attempt shown in the progress modal: its phase, and what each button does. */
export class PaymentSession<T> {
  readonly phase = signal<PaymentPhase>('contacting');
  readonly message = signal<string | null>(null);
  /** True once the result is decided; from then on the modal may close. */
  readonly done = signal(false);
  readonly result: Promise<PaymentResult<T>>;

  private value?: T;
  private resolve!: (result: PaymentResult<T>) => void;

  constructor(
    private readonly action: () => Promise<T>,
    private readonly minContactMs: number,
  ) {
    this.result = new Promise((resolve) => (this.resolve = resolve));
  }

  /** Runs the action and the minimum contact time together; the phase changes when both are over. */
  async start(): Promise<void> {
    this.phase.set('contacting');
    this.message.set(null);
    const [outcome] = await Promise.all([
      this.action().then(
        (value) => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error }),
      ),
      wait(this.minContactMs),
    ]);
    if (this.done()) {
      return;
    }
    if (outcome.ok) {
      this.value = outcome.value;
      this.phase.set('success');
      return;
    }
    const error = outcome.error instanceof PaymentError ? outcome.error : null;
    this.message.set(error?.message ?? GENERIC_FAILURE);
    if (error?.kind === 'rejected') {
      this.finish({ status: 'rejected', message: error.message });
    } else {
      this.phase.set(error?.kind === 'declined' ? 'declined' : 'error');
    }
  }

  accept(): void {
    this.finish({ status: 'success', value: this.value });
  }

  changeCard(): void {
    this.finish({ status: 'declined', message: this.message() ?? undefined });
  }

  retry(): void {
    void this.start();
  }

  /** Cerrar, or the modal closed from outside once it could. */
  close(): void {
    const phase = this.phase();
    if (phase === 'success') {
      this.accept();
      return;
    }
    const message = this.message() ?? undefined;
    this.finish({ status: phase === 'declined' ? 'dismissed' : 'error', message });
  }

  private finish(result: PaymentResult<T>): void {
    if (!this.done()) {
      this.done.set(true);
      this.resolve(result);
    }
  }
}

/** Shows "Contactando con tu banco…" while a money payment runs, then its outcome. The modal is presentation only. */
@Injectable({ providedIn: 'root' })
export class PaymentProgressService {
  private readonly modals = inject(ModalController);

  async run<T>(request: PaymentRequest<T>): Promise<PaymentResult<T>> {
    const session = new PaymentSession(
      request.action,
      prefersReducedMotion() ? MIN_CONTACT_REDUCED_MS : MIN_CONTACT_MS,
    );
    const modal = await this.modals.create({
      component: PaymentProgressModalComponent,
      componentProps: { session, amount: request.amount, method: request.method },
      cssClass: 'payment-progress-modal',
      backdropDismiss: false,
      // Also blocks the hardware back button while the bank is being contacted.
      canDismiss: async () => session.done() || session.phase() !== 'contacting',
    });
    await modal.present();
    void modal.onDidDismiss().then(() => session.close());
    void session.start();
    const result = await session.result;
    await modal.dismiss();
    return result;
  }
}
