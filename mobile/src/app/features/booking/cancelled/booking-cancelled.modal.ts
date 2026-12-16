import { Component, computed, inject, input } from '@angular/core';
import { IonButton, ModalController } from '@ionic/angular';

import { BookingRefund } from '../../../shared/models';
import { refundMessage } from '../booking-refund';

/** Shown after a booking is cancelled: a check, and what was given back (fade modal, like the booking progress). */
@Component({
  selector: 'app-booking-cancelled-modal',
  imports: [IonButton],
  template: `
    <div class="sheet" aria-live="polite">
      <svg class="mark success" data-testid="check" viewBox="0 0 52 52" aria-hidden="true">
        <circle class="mark-circle" cx="26" cy="26" r="24" />
        <path class="mark-path" d="M15 27 l7 7 l15 -16" />
      </svg>
      <h2 data-testid="title">Reserva cancelada</h2>
      <p class="refund" data-testid="refund-line">{{ message() }}</p>
      <ion-button expand="block" data-testid="accept" (click)="accept()">Aceptar</ion-button>
    </div>
  `,
  styles: `
    .sheet {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--app-space-1);
      padding: var(--app-space-3) var(--app-space-2) var(--app-space-2);
      text-align: center;
    }
    h2 {
      margin: var(--app-space-1) 0 0;
      font-size: 22px;
      font-weight: 700;
    }
    .refund {
      margin: 0 0 var(--app-space-1);
      color: var(--app-muted);
    }
    ion-button {
      width: 100%;
    }
  `,
})
export class BookingCancelledModalComponent {
  private readonly modals = inject(ModalController);
  readonly refund = input<BookingRefund | null>(null);
  protected readonly message = computed(() => refundMessage(this.refund()));

  protected accept(): void {
    void this.modals.dismiss();
  }
}
