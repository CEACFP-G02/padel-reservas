import { Component, OnInit, PendingTasks, computed, inject, input, linkedSignal, signal } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonCheckbox,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonRadio,
  IonRadioGroup,
  IonText,
  IonTitle,
  IonToolbar,
  ModalController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  calendarOutline,
  cardOutline,
  pricetagOutline,
  tennisballOutline,
  ticketOutline,
  timeOutline,
} from 'ionicons/icons';

import { Booking, CreateBookingRequest, IsoDate, SlotResponse } from '../../../shared/models';
import { PaymentError } from '../../../shared/payment/payment-error';
import { PaymentProgressService } from '../../../shared/payment/payment-progress.service';
import { formatDay, formatPrice } from '../../../shared/util/format';
import { PaymentMethodFacade } from '../../payment-method/payment-method.facade';
import { WalletFacade } from '../../wallet/wallet.facade';
import { courtKind } from '../../court/court-schedule';
import { CourtFacade } from '../../court/court.facade';
import { BookingFacade, BookingGroupRequest } from '../booking.facade';
import { GroupPlan, groupPaymentLabel, groupSummaryLabel, lineLabel, planGroup } from '../booking-group';

addIcons({ alertCircleOutline, calendarOutline, cardOutline, pricetagOutline, tennisballOutline, ticketOutline, timeOutline });

/**
 * Confirm-and-book step for one free slot on one or more of its free courts, paid credit first (docs/api.md,
 * "Paying a client booking"): credits cover the first slots, the rest is charged to the card the client picks (the
 * default one preselected). The server makes the final split; this shows it with the last known balance.
 * One court dismisses with role `booked` (data: the booking); several with `group` (data: the group outcome) once
 * at least one is booked. `taken` (409 on the first court: someone else got it first) or `cancel` otherwise; any
 * other failure is shown here so the client can retry.
 */
@Component({
  selector: 'app-booking-confirm-modal',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonCheckbox,
    IonContent,
    IonFooter,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonNote,
    IonRadioGroup,
    IonRadio,
    IonText,
    IonIcon,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Confirmar reserva</ion-title>
        <ion-buttons slot="end">
          <ion-button data-testid="cancel-booking" (click)="cancel()">Cancelar</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <section class="summary" aria-label="Resumen">
        <div class="summary-court">
          <span class="summary-icon"><ion-icon name="tennisball-outline" aria-hidden="true" /></span>
          <span class="summary-court-name">{{ headline() }}</span>
        </div>
        <ion-list lines="none" class="summary-rows">
          <ion-item>
            <ion-icon slot="start" name="calendar-outline" aria-hidden="true" />
            <ion-label>Día</ion-label>
            <ion-note slot="end">{{ day() }}</ion-note>
          </ion-item>
          <ion-item>
            <ion-icon slot="start" name="time-outline" aria-hidden="true" />
            <ion-label>Hora</ion-label>
            <ion-note slot="end">{{ slot().start }} – {{ slot().end }}</ion-note>
          </ion-item>
          <ion-item>
            <ion-icon slot="start" name="pricetag-outline" aria-hidden="true" />
            <ion-label>Precio</ion-label>
            <ion-note slot="end" class="price">{{ priceLabel() }}</ion-note>
          </ion-item>
        </ion-list>
      </section>

      <ion-list inset="true" class="court-options">
        <ion-list-header>{{ slot().courtIds.length === 1 ? 'Pista' : 'Pistas' }}</ion-list-header>
        @for (row of courtRows(); track row.id) {
          <ion-item data-testid="court-row">
            <ion-checkbox
              data-testid="court-option"
              labelPlacement="end"
              justify="start"
              [checked]="row.checked"
              (ionChange)="toggleCourt(row.id, $event.detail.checked)"
            >
              <span class="court-name">{{ row.label }}</span>
              @if (row.kind) {
                <span class="court-kind">{{ row.kind }}</span>
              }
            </ion-checkbox>
            <ion-note slot="end" class="court-price">{{ row.price }}</ion-note>
          </ion-item>
        }
      </ion-list>

      @if (plan().courts > 1) {
        <section class="group-lines" aria-label="Tus reservas">
          @for (line of plan().lines; track line.courtId) {
            <div class="group-line" data-testid="group-line">
              <span class="line-court">{{ labelOf(line.courtId) }}</span>
              <span class="line-time">{{ slot().start }} – {{ slot().end }}</span>
              <span class="line-split">{{ lineSplit(line) }}</span>
              <strong class="line-total">{{ money(line.total) }}</strong>
            </div>
          }
        </section>
      }

      <section class="split" data-testid="payment-split" aria-label="Pago">
        <div class="split-row">
          <span><ion-icon name="ticket-outline" aria-hidden="true" /> Créditos usados</span>
          <strong>{{ creditsUsed() ?? '—' }}</strong>
        </div>
        <div class="split-row">
          <span><ion-icon name="card-outline" aria-hidden="true" /> Importe a cobrar</span>
          <strong class="amount">{{ amountLabel() }}</strong>
        </div>
      </section>

      @if (needsCard()) {
        @if (payments.methods().length) {
          <ion-list inset="true" class="card-options" data-testid="card-options" [class.attention]="pickAnotherCard()">
            <ion-list-header>Tarjeta</ion-list-header>
            <ion-radio-group [value]="selectedCard()" (ionChange)="pickCard($event.detail.value)">
              @for (method of payments.methods(); track method.id) {
                <ion-item>
                  <ion-radio data-testid="card-option" [value]="method.id">
                    {{ method.brand }} •••• {{ method.last4 }}
                    @if (method.default) {
                      <span class="default">Predeterminada</span>
                    }
                  </ion-radio>
                </ion-item>
              }
            </ion-radio-group>
          </ion-list>
        } @else {
          <div class="state-info"><p>Añade una tarjeta en Monedero para pagar el importe.</p></div>
        }
      }

      @if (failure(); as message) {
        <div class="state-error" role="alert">
          <ion-icon name="alert-circle-outline" aria-hidden="true" />
          <ion-text><p>{{ message }}</p></ion-text>
        </div>
      }

    </ion-content>

    <ion-footer class="checkout-bar">
      <div class="checkout-summary">
        <strong data-testid="group-summary">{{ summary() }}</strong>
        <span data-testid="group-payment">{{ paymentLine() }}</span>
      </div>
      <ion-button expand="block" data-testid="confirm-booking" [disabled]="!canBook()" (click)="confirm()">
        {{ buttonLabel() }}
      </ion-button>
    </ion-footer>
  `,
  styles: `
    .summary {
      margin-bottom: var(--app-space-2);
      padding: var(--app-space-2);
      border: 1px solid var(--app-border);
      border-radius: var(--app-radius);
      background: var(--app-surface);
      box-shadow: var(--app-shadow);
    }
    .summary-court {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--app-border);
    }
    .summary-icon {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: var(--app-radius-sm);
      background: var(--ion-color-primary);
      color: var(--ion-color-primary-contrast);
      box-shadow: inset 0 -3px 0 var(--ion-color-secondary);
      font-size: 22px;
    }
    .summary-court-name {
      font-size: 20px;
      font-weight: 700;
    }
    .summary-rows {
      padding: 0;
      background: transparent;
    }
    .summary-rows ion-item {
      --background: transparent;
      --padding-start: 0;
      --inner-padding-end: 0;
      --min-height: 44px;
    }
    .summary-rows ion-icon {
      margin-inline-end: 12px;
      color: var(--app-muted);
      font-size: 20px;
    }
    .summary-rows ion-note {
      color: var(--ion-text-color);
      font-size: 15px;
      font-weight: 600;
    }
    .summary-rows ion-note.price {
      color: var(--ion-color-primary);
    }
    .card-options {
      transition: box-shadow 200ms ease;
    }
    .card-options.attention {
      box-shadow: 0 0 0 2px var(--ion-color-secondary);
    }
    .court-options ion-list-header,
    .card-options ion-list-header {
      padding-inline-start: var(--app-space-2);
    }
    .split {
      margin-bottom: var(--app-space-2);
      padding: 12px var(--app-space-2);
      border-radius: var(--app-radius-sm);
      background: var(--app-accent-soft);
      color: var(--app-on-accent-soft);
    }
    .split-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 32px;
    }
    .split-row span {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .split-row strong {
      font-variant-numeric: tabular-nums;
    }
    .split-row .amount {
      color: var(--ion-color-primary);
    }
    .default {
      margin-inline-start: 8px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--app-accent-soft);
      color: var(--app-on-accent-soft);
      font-size: 12px;
      font-weight: 600;
    }
  `,
})
export class BookingConfirmModalComponent implements OnInit {
  protected readonly bookings = inject(BookingFacade);
  private readonly wallet = inject(WalletFacade);
  protected readonly payments = inject(PaymentMethodFacade);
  private readonly modal = inject(ModalController);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly payment = inject(PaymentProgressService);
  private readonly courtCatalogue = inject(CourtFacade);

  readonly date = input.required<IsoDate>();
  readonly slot = input.required<SlotResponse>();

  /** Checked courts; a slot with a single free court starts with it checked, several start unchecked. */
  protected readonly checked = linkedSignal<number[]>(() => {
    const ids = this.slot().courtIds;
    return ids.length === 1 ? [...ids] : [];
  });
  /** Checked courts in the order shown, which is the order the bookings are sent. */
  protected readonly selectedIds = computed(() => this.slot().courtIds.filter((id) => this.checked().includes(id)));
  protected readonly day = computed(() => formatDay(this.date()));
  protected readonly failure = signal<string | null>(null);

  protected readonly courtRows = computed(() =>
    this.slot().courtIds.map((id) => {
      const court = this.courtCatalogue.courts().find((c) => c.id === id);
      return {
        id,
        label: this.labelOf(id),
        kind: court ? courtKind(court) : null,
        price: formatPrice(this.priceOf(id)),
        checked: this.checked().includes(id),
      };
    }),
  );

  /** The expected split of the checked courts with the last known balance (0 while unknown). */
  protected readonly plan = computed<GroupPlan>(() =>
    planGroup(
      this.selectedIds().map((courtId) => ({ courtId, price: this.priceOf(courtId) })),
      1,
      this.wallet.balance() ?? 0,
    ),
  );
  private readonly balanceKnown = computed(() => this.wallet.balance() !== null);
  protected readonly creditsUsed = computed(() => (this.balanceKnown() ? this.plan().credits : null));
  protected readonly amount = computed(() => (this.balanceKnown() ? this.plan().amount : 0));
  protected readonly amountLabel = computed(() => (this.balanceKnown() ? formatPrice(this.amount()) : '—'));
  protected readonly needsCard = computed(() => this.amount() > 0);
  protected readonly headline = computed(() => {
    const ids = this.selectedIds();
    return ids.length === 1 ? this.labelOf(ids[0]) : ids.length ? `${ids.length} pistas` : 'Elige pista';
  });
  protected readonly priceLabel = computed(() =>
    formatPrice(this.selectedIds().length ? this.plan().total : this.slot().price),
  );
  protected readonly summary = computed(() => groupSummaryLabel(this.plan()));
  protected readonly paymentLine = computed(() => (this.balanceKnown() ? groupPaymentLabel(this.plan()) : ''));
  protected readonly buttonLabel = computed(() => {
    const ids = this.selectedIds();
    return ids.length > 1 ? `Reservar ${ids.length} pistas` : ids.length ? `Reservar ${this.labelOf(ids[0])}` : 'Reservar';
  });

  /** The card the client picked; until then the default one, or the first. */
  protected readonly cardId = signal<number | null>(null);
  /** The card was declined and the client chose to change it: the card list is highlighted. */
  protected readonly pickAnotherCard = signal(false);
  protected readonly selectedCard = computed(() => {
    const methods = this.payments.methods();
    const picked = methods.find((method) => method.id === this.cardId());
    return (picked ?? methods.find((method) => method.default) ?? methods[0])?.id ?? null;
  });
  protected readonly canBook = computed(
    () =>
      this.selectedIds().length > 0 &&
      !this.bookings.loading() &&
      this.creditsUsed() !== null &&
      (!this.needsCard() || this.selectedCard() !== null),
  );

  protected readonly money = formatPrice;
  protected readonly lineSplit = lineLabel;

  protected labelOf(id: number): string {
    return this.courtCatalogue.courts().find((court) => court.id === id)?.name ?? `Pista ${id}`;
  }

  /** The court's own slot price when its schedule is known, else the slot's (lowest) price. */
  private priceOf(id: number): number {
    return this.courtCatalogue.schedules()[id]?.price ?? this.slot().price;
  }

  protected toggleCourt(id: number, on: boolean): void {
    this.checked.update((ids) => (on ? (ids.includes(id) ? ids : [...ids, id]) : ids.filter((other) => other !== id)));
  }

  ngOnInit(): void {
    void this.wallet.refreshBalance();
    void this.payments.listMethods();
    void this.courtCatalogue.listCourts();
  }

  protected async confirm(): Promise<void> {
    if (this.selectedIds().length > 1) {
      return this.confirmGroup();
    }
    const done = this.pendingTasks.add();
    try {
      this.failure.set(null);
      this.pickAnotherCard.set(false);
      const { start, end } = this.slot();
      const paymentMethodId = this.needsCard() ? this.selectedCard() : null;
      const request: CreateBookingRequest = {
        courtId: this.selectedIds()[0],
        date: this.date(),
        slots: [{ start, end }],
        ...(paymentMethodId !== null && { paymentMethodId }),
      };
      const booking = paymentMethodId === null ? await this.bookings.createBooking(request) : await this.pay(request);
      if (booking) {
        void this.wallet.refreshBalance();
        await this.modal.dismiss(booking, 'booked');
      } else if (this.bookings.slotTaken()) {
        await this.modal.dismiss(null, 'taken');
      } else if (!this.failure()) {
        this.failure.set(this.bookings.error() ?? 'No se pudo crear la reserva.');
      }
    } finally {
      done();
    }
  }

  /** Several courts: booked one after the other; once any is booked the group result tells the rest. */
  private async confirmGroup(): Promise<void> {
    const done = this.pendingTasks.add();
    try {
      this.failure.set(null);
      this.pickAnotherCard.set(false);
      const { start, end } = this.slot();
      const paymentMethodId = this.needsCard() ? this.selectedCard() : null;
      const card = this.payments.methods().find((method) => method.id === paymentMethodId);
      const group: BookingGroupRequest = {
        courtIds: this.selectedIds(),
        date: this.date(),
        slots: [{ start, end }],
        ...(paymentMethodId !== null && {
          paymentMethodId,
          charge: { amount: this.amount(), method: card ? { brand: card.brand, last4: card.last4 } : null },
        }),
      };
      const outcome = await this.bookings.bookMany(group);
      if (outcome.booked.length) {
        void this.wallet.refreshBalance();
        await this.modal.dismiss(outcome, 'group');
      } else if (this.bookings.slotTaken()) {
        await this.modal.dismiss(null, 'taken');
      } else {
        this.pickAnotherCard.set(outcome.paymentStatus === 'declined');
        this.failure.set(outcome.error ?? this.bookings.error() ?? 'No se pudo crear la reserva.');
      }
    } finally {
      done();
    }
  }

  protected pickCard(id: number): void {
    this.cardId.set(id);
    this.pickAnotherCard.set(false);
  }

  /** Books inside the bank progress (money remainder only). Resolves to `null` unless paid. */
  private async pay(request: CreateBookingRequest): Promise<Booking | null> {
    const card = this.payments.methods().find((method) => method.id === request.paymentMethodId);
    const result = await this.payment.run({
      amount: this.amount(),
      method: card ? { brand: card.brand, last4: card.last4 } : null,
      action: async () => {
        const booking = await this.bookings.createBooking(request);
        if (!booking) {
          throw new PaymentError(
            this.bookings.failureKind() ?? 'failed',
            this.bookings.error() ?? 'No se pudo crear la reserva.',
          );
        }
        return booking;
      },
    });
    if (result.status === 'success' && result.value) {
      return result.value;
    }
    this.pickAnotherCard.set(result.status === 'declined');
    if (!this.bookings.slotTaken()) {
      this.failure.set(result.message ?? this.bookings.error() ?? 'No se pudo crear la reserva.');
    }
    return null;
  }

  protected cancel(): void {
    void this.modal.dismiss(null, 'cancel');
  }
}
