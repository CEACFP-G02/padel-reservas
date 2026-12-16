import { Injectable, computed, inject, signal } from '@angular/core';
import { ModalController } from '@ionic/angular';

import { IsoDate, PaymentMethod, TimeRange } from '../../../shared/models';
import { prefersReducedMotion } from '../../../shared/ui/overlay-animations';
import { BookingGroupOutcome } from '../booking.facade';
import { BookingProgressModalComponent } from './booking-progress.modal';

/** Minimum time of the booking phase, and of booking + charging when money is due (not added up). */
export const MIN_BOOKING_MS = 1500;
export const MIN_CHARGING_MS = 2200;
/** Every minimum with reduced motion. */
export const MIN_REDUCED_MS = 600;
/** With money due, the booking phase hands over to charging after this long. */
export const CHARGING_AFTER_MS = 600;
const CHARGING_AFTER_REDUCED_MS = 200;

export type BookingPhase = 'confirm' | 'booking' | 'charging' | 'success' | 'partial' | 'declined' | 'error' | 'rejected';

/** One court to book: its name, the slots and their total price. */
export interface BookingProgressCourt {
  id: number;
  name: string;
  slots: TimeRange[];
  price: number;
}

/** The expected split (last known balance): `credits` slots by credit, `cardAmount` EUR to `method`. */
export interface BookingProgressPayment {
  credits: number;
  cardAmount: number;
  method: PaymentMethod | null;
}

export interface BookingProgressRequest {
  date: IsoDate;
  courts: BookingProgressCourt[];
  payment: BookingProgressPayment;
  /** The client's cards, offered in the confirm phase when money is due. */
  methods?: PaymentMethod[];
  /** Books every court (one after the other) with the chosen card, `null` when no money is due. Should not reject. */
  action: (paymentMethodId: number | null) => Promise<BookingGroupOutcome>;
}

/**
 * - `cancelled`: closed on the confirm phase, nothing sent;
 * - `booked` / `partial`: every court / some courts booked;
 * - `failed`: nothing booked (declined, refused, error);
 * `next` is where the client asked to go: Mis reservas, a new search, or nowhere.
 */
export interface BookingProgressResult {
  status: 'cancelled' | 'booked' | 'partial' | 'failed';
  outcome: BookingGroupOutcome | null;
  next: 'bookings' | 'search' | null;
}

export interface BookingProgressTiming {
  bookingMs: number;
  chargingMs: number;
  chargingAfterMs: number;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const GENERIC_FAILURE = 'No se pudo completar la reserva.';

export function timingFor(reducedMotion: boolean): BookingProgressTiming {
  return reducedMotion
    ? { bookingMs: MIN_REDUCED_MS, chargingMs: MIN_REDUCED_MS, chargingAfterMs: CHARGING_AFTER_REDUCED_MS }
    : { bookingMs: MIN_BOOKING_MS, chargingMs: MIN_CHARGING_MS, chargingAfterMs: CHARGING_AFTER_MS };
}

/** One checkout shown in the booking progress modal: its phase, and what each button does. */
export class BookingProgressSession {
  readonly phase = signal<BookingPhase>('confirm');
  readonly outcome = signal<BookingGroupOutcome | null>(null);
  readonly message = signal<string | null>(null);
  /** The card was declined and the client chose to change it: the card list is highlighted. */
  readonly pickCard = signal(false);
  /** True once the result is decided; from then on the modal may close. */
  readonly done = signal(false);
  readonly result: Promise<BookingProgressResult>;

  private readonly cardId = signal<number | null>(null);
  readonly method = computed<PaymentMethod | null>(() => {
    const picked = this.request.methods?.find((method) => method.id === this.cardId());
    return picked ?? this.request.payment.method;
  });
  readonly moneyDue = this.request.payment.cardAmount > 0;
  readonly canConfirm = computed(() => !this.moneyDue || this.method() !== null);
  /** The failure was a slot taken on the first court. */
  readonly taken = computed(() => this.outcome()?.slotTaken ?? false);

  private resolve!: (result: BookingProgressResult) => void;

  constructor(
    readonly request: BookingProgressRequest,
    private readonly timing: BookingProgressTiming,
  ) {
    this.result = new Promise((resolve) => (this.resolve = resolve));
  }

  confirm(): void {
    if (this.phase() === 'confirm' && this.canConfirm()) {
      void this.book();
    }
  }

  selectCard(id: number): void {
    this.cardId.set(id);
    this.pickCard.set(false);
  }

  cancel(): void {
    this.finish({ status: 'cancelled', outcome: null, next: null });
  }

  accept(): void {
    this.finish({ status: 'booked', outcome: this.outcome(), next: 'bookings' });
  }

  myBookings(): void {
    this.finish({ status: 'partial', outcome: this.outcome(), next: 'bookings' });
  }

  changeCard(): void {
    this.pickCard.set(true);
    this.phase.set('confirm');
  }

  retry(): void {
    void this.book();
  }

  searchAgain(): void {
    this.finish({ status: 'failed', outcome: this.outcome(), next: 'search' });
  }

  /** Cerrar, or the modal closed from outside once it could. */
  close(): void {
    switch (this.phase()) {
      case 'confirm':
        return this.cancel();
      case 'success':
        return this.accept();
      case 'partial':
        return this.finish({ status: 'partial', outcome: this.outcome(), next: null });
      default:
        return this.finish({ status: 'failed', outcome: this.outcome(), next: null });
    }
  }

  /** Only the confirm phase may be dismissed from outside (backdrop, hardware back), or a decided session. */
  canDismiss(): boolean {
    return this.done() || this.phase() === 'confirm';
  }

  /** Runs the sequence and the minimum time together; the outcome shows when both are over. */
  private async book(): Promise<void> {
    this.phase.set('booking');
    this.message.set(null);
    this.outcome.set(null);
    this.pickCard.set(false);
    const { bookingMs, chargingMs, chargingAfterMs } = this.timing;
    const sequence = this.request.action(this.moneyDue ? (this.method()?.id ?? null) : null).catch(() => null);
    let outcome: BookingGroupOutcome | null;
    if (this.moneyDue) {
      await wait(chargingAfterMs);
      if (this.phase() === 'booking') {
        this.phase.set('charging');
      }
      [outcome] = await Promise.all([sequence, wait(Math.max(bookingMs, chargingMs) - chargingAfterMs)]);
    } else {
      [outcome] = await Promise.all([sequence, wait(bookingMs)]);
    }
    if (!this.done()) {
      this.show(outcome);
    }
  }

  private show(outcome: BookingGroupOutcome | null): void {
    this.outcome.set(outcome);
    if (!outcome) {
      this.message.set(GENERIC_FAILURE);
      this.phase.set('error');
      return;
    }
    this.message.set(outcome.error);
    if (outcome.booked.length === outcome.results.length) {
      this.phase.set('success');
    } else if (outcome.booked.length) {
      this.phase.set('partial');
    } else {
      this.message.set(outcome.error ?? GENERIC_FAILURE);
      this.phase.set(
        outcome.failureKind === 'declined' ? 'declined' : outcome.failureKind === 'rejected' ? 'rejected' : 'error',
      );
    }
  }

  private finish(result: BookingProgressResult): void {
    if (!this.done()) {
      this.done.set(true);
      this.resolve(result);
    }
  }
}

/**
 * One modal for the whole checkout of one or more courts: confirm, booking, charging (when money is due), then the
 * outcome. The modal is presentation only; the session decides the phases.
 */
@Injectable({ providedIn: 'root' })
export class BookingProgressService {
  private readonly modals = inject(ModalController);

  async run(request: BookingProgressRequest): Promise<BookingProgressResult> {
    const session = new BookingProgressSession(request, timingFor(prefersReducedMotion()));
    const modal = await this.modals.create({
      component: BookingProgressModalComponent,
      componentProps: { session },
      cssClass: 'booking-progress-modal',
      backdropDismiss: true,
      // Also blocks the hardware back button outside the confirm phase.
      canDismiss: async () => session.canDismiss(),
    });
    await modal.present();
    void modal.onDidDismiss().then(() => session.close());
    const result = await session.result;
    await modal.dismiss();
    return result;
  }
}
