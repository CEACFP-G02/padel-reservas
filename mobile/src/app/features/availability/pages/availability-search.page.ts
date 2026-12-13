import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonCheckbox,
  IonChip,
  IonContent,
  IonDatetime,
  IonFooter,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, calendarClearOutline, calendarOutline, timeOutline } from 'ionicons/icons';

import { IsoDate, SlotResponse } from '../../../shared/models';
import { BrandMarkComponent } from '../../../shared/ui/brand-mark.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { toIsoDate } from '../../../shared/util/date';
import { formatDay, formatPrice } from '../../../shared/util/format';
import { BookingFacade } from '../../booking/booking.facade';
import { groupPaymentLabel, groupSummaryLabel, planGroup } from '../../booking/booking-group';
import { BookingProgressService } from '../../booking/progress/booking-progress.service';
import { courtKind } from '../../court/court-schedule';
import { CourtFacade } from '../../court/court.facade';
import { PaymentMethodFacade } from '../../payment-method/payment-method.facade';
import { WalletFacade } from '../../wallet/wallet.facade';
import { trackActiveClub } from '../../../core/club/club-switch';
import { AvailabilityFacade } from '../availability.facade';

addIcons({ alertCircleOutline, calendarClearOutline, calendarOutline, timeOutline });

/**
 * Headline screen: date + number of courts → free slots, or nearby days when the day is full. Tapping a slot shows
 * its free courts to check (one or more); the sticky bar sums them and opens the booking progress modal.
 */
@Component({
  selector: 'app-availability-search',
  imports: [
    BrandMarkComponent,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonCheckbox,
    IonContent,
    IonFooter,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonText,
    IonChip,
    IonDatetime,
    IonSelect,
    IonSelectOption,
    IonSpinner,
    IonIcon,
    EmptyStateComponent,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Reservar</ion-title>
        <ion-buttons slot="end">
          <ion-button routerLink="courts">Pistas</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <div class="page">
      <section class="search-card" aria-label="Buscar">
      <ion-datetime
        presentation="date"
        locale="es-ES"
        [firstDayOfWeek]="1"
        [min]="today"
        [value]="date()"
        (ionChange)="onDateChange($event.detail.value)"
      />

      <ion-list lines="none" class="courts-picker">
        <ion-item>
          <app-brand-mark slot="start" class="picker-mark" [size]="24" />
          <ion-select label="Pistas a la vez" [value]="courts()" (ionChange)="courts.set($event.detail.value)">
            @for (n of courtOptions; track n) {
              <ion-select-option [value]="n">{{ n }}</ion-select-option>
            }
          </ion-select>
        </ion-item>
      </ion-list>

      <ion-button expand="block" data-testid="search" (click)="search()" [disabled]="facade.loading()">Buscar</ion-button>
      </section>

      @if (facade.loading()) {
        <div class="state-loading"><ion-spinner color="primary" /></div>
      }
      @if (facade.error(); as error) {
        <div class="state-error" role="alert">
          <ion-icon name="alert-circle-outline" aria-hidden="true" />
          <ion-text><p>{{ error }}</p></ion-text>
        </div>
      }

      @if (facade.result(); as result) {
        @if (result.available) {
          <h2 class="section-title">Turnos libres · {{ day(result.requestedDate) }}</h2>
          <ion-list class="cards slots" lines="none">
            @for (slot of result.slots; track slot.start) {
              <ion-item
                button
                class="tap-card slot"
                data-testid="slot"
                [class.selected]="selected()?.slot === slot"
                [attr.aria-expanded]="selected()?.slot === slot"
                (click)="select(result.requestedDate, slot)"
              >
                <ion-icon slot="start" name="time-outline" class="slot-icon" aria-hidden="true" />
                <ion-label>
                  <h2>{{ slot.start }} – {{ slot.end }}</h2>
                  <p>{{ courtsLabel(slot) }}</p>
                </ion-label>
                <ion-note slot="end" class="price">{{ price(slot.price) }}</ion-note>
              </ion-item>
              @if (selected()?.slot === slot) {
                <div class="court-picker" data-testid="court-picker">
                  @for (row of courtRows(); track row.id) {
                    <ion-item lines="none" data-testid="court-row">
                      <ion-checkbox
                        data-testid="court-option"
                        labelPlacement="end"
                        justify="start"
                        [checked]="row.checked"
                        (ionChange)="toggleCourt(row.id, $event.detail.checked)"
                      >
                        <span class="court-name">{{ row.name }}</span>
                        @if (row.kind) {
                          <span class="court-kind">{{ row.kind }}</span>
                        }
                      </ion-checkbox>
                      <ion-note slot="end" class="court-price">{{ row.price }}</ion-note>
                    </ion-item>
                  }
                </div>
              }
            }
          </ion-list>
        } @else {
          <ion-text class="state-info">
            <p>
              @if (result.courtsRequested > 1) {
                No hay {{ result.courtsRequested }} pistas libres a la vez ese día.
              } @else {
                No quedan turnos libres ese día.
              }
            </p>
          </ion-text>
          @if (upcomingDays().length) {
            <h2 class="section-title">Días cercanos con hueco</h2>
            <div class="chips">
              @for (alt of upcomingDays(); track alt.date) {
                <ion-chip data-testid="alternative-day" (click)="searchDay(alt.date)">
                  <ion-icon name="calendar-outline" color="primary" aria-hidden="true" />
                  <ion-label>{{ day(alt.date) }} · {{ alt.freeSlotCount }} {{ alt.freeSlotCount === 1 ? 'turno' : 'turnos' }}</ion-label>
                </ion-chip>
              }
            </div>
          } @else {
            <app-empty-state icon="calendar-clear-outline" message="Tampoco hay hueco en los días cercanos." />
          }
        }
      }
      </div>
    </ion-content>

    @if (selected()) {
      <ion-footer class="checkout-bar">
        <div class="checkout-summary">
          <strong data-testid="group-summary">{{ summary() }}</strong>
          <span data-testid="group-payment">{{ paymentLine() }}</span>
        </div>
        <ion-button expand="block" data-testid="checkout" [disabled]="!canBook()" (click)="checkout()">
          {{ buttonLabel() }}
        </ion-button>
      </ion-footer>
    }
  `,
  styles: `
    .search-card {
      margin-bottom: var(--app-space-2);
      padding: var(--app-space-1) var(--app-space-2) var(--app-space-2);
      border: 1px solid var(--app-border);
      border-radius: var(--app-radius);
      background: var(--app-surface);
      box-shadow: var(--app-shadow);
    }
    ion-datetime {
      --background: transparent;
      width: 100%;
      max-width: none;
    }
    .courts-picker {
      margin: var(--app-space-1) 0 0;
      padding: 0;
      background: transparent;
    }
    .courts-picker ion-item {
      --background: var(--app-neutral-soft);
      --border-radius: var(--app-radius-sm);
      border-radius: var(--app-radius-sm);
    }
    .picker-mark {
      margin-inline-end: 16px;
      color: var(--ion-color-primary);
    }
    .slot-icon {
      margin-inline-end: var(--app-space-2);
      padding: 8px;
      border-radius: var(--app-radius-sm);
      background: var(--app-primary-soft);
      color: var(--app-on-primary-soft);
      font-size: 20px;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
    }
  `,
})
export class AvailabilitySearchPage {
  protected readonly facade = inject(AvailabilityFacade);
  private readonly bookings = inject(BookingFacade);
  private readonly progress = inject(BookingProgressService);
  private readonly wallet = inject(WalletFacade);
  private readonly payments = inject(PaymentMethodFacade);
  private readonly courtCatalogue = inject(CourtFacade);
  private readonly router = inject(Router);

  protected readonly today = toIsoDate(new Date());
  protected readonly courtOptions = [1, 2, 3, 4];
  protected readonly date = signal<IsoDate>(this.today);
  protected readonly courts = signal(1);

  /** The slot being booked, with its date; `null` when none is open. */
  protected readonly selected = signal<{ date: IsoDate; slot: SlotResponse } | null>(null);
  /** Checked courts of the selected slot. */
  private readonly checked = signal<number[]>([]);
  /** Checked courts in the order shown, which is the order the bookings are sent. */
  private readonly selectedIds = computed(() =>
    (this.selected()?.slot.courtIds ?? []).filter((id) => this.checked().includes(id)),
  );

  /** The API already clamps the window to today; never offer a past day regardless. */
  protected readonly upcomingDays = computed(() =>
    (this.facade.result()?.alternativeDays ?? []).filter((alt) => alt.date >= this.today),
  );

  protected readonly courtRows = computed(() =>
    (this.selected()?.slot.courtIds ?? []).map((id) => {
      const court = this.courtCatalogue.courts().find((c) => c.id === id);
      return {
        id,
        name: this.nameOf(id),
        kind: court ? courtKind(court) : null,
        price: formatPrice(this.priceOf(id)),
        checked: this.checked().includes(id),
      };
    }),
  );

  /** The expected split of the checked courts with the last known balance (0 while unknown). */
  private readonly plan = computed(() =>
    planGroup(
      this.selectedIds().map((courtId) => ({ courtId, price: this.priceOf(courtId) })),
      1,
      this.wallet.balance() ?? 0,
    ),
  );
  protected readonly summary = computed(() => groupSummaryLabel(this.plan()));
  protected readonly paymentLine = computed(() =>
    this.wallet.balance() === null ? '' : groupPaymentLabel(this.plan()),
  );
  protected readonly buttonLabel = computed(() => {
    const ids = this.selectedIds();
    return ids.length > 1 ? `Reservar ${ids.length} pistas` : ids.length ? `Reservar ${this.nameOf(ids[0])}` : 'Reservar';
  });
  protected readonly canBook = computed(() => this.selectedIds().length > 0 && this.wallet.balance() !== null);

  protected readonly day = formatDay;
  protected readonly price = formatPrice;

  private readonly clubChanged = trackActiveClub();

  constructor() {
    void this.courtCatalogue.listCourts();
  }

  /** Ionic keeps the page alive: after a club switch, start over with that club's courts. */
  ionViewWillEnter(): void {
    if (this.clubChanged()) {
      this.selected.set(null);
      void this.courtCatalogue.listCourts();
    }
  }

  protected courtsLabel(slot: SlotResponse): string {
    return `${slot.courtIds.length === 1 ? 'Pista' : 'Pistas'} ${slot.courtIds.join(', ')}`;
  }

  protected onDateChange(value: string | string[] | null | undefined): void {
    if (typeof value === 'string') {
      this.date.set(toIsoDate(value));
    }
  }

  protected search(): void {
    this.selected.set(null);
    void this.facade.getAvailability({ date: this.date(), courts: this.courts() });
  }

  protected searchDay(date: IsoDate): void {
    this.date.set(date);
    this.search();
  }

  /** Opens a slot's courts (a single free court comes checked), or closes it when tapped again. */
  protected select(date: IsoDate, slot: SlotResponse): void {
    if (this.selected()?.slot === slot) {
      this.selected.set(null);
      return;
    }
    this.selected.set({ date, slot });
    this.checked.set(slot.courtIds.length === 1 ? [...slot.courtIds] : []);
    void this.wallet.refreshBalance();
    void this.payments.listMethods();
  }

  protected toggleCourt(id: number, on: boolean): void {
    this.checked.update((ids) => (on ? (ids.includes(id) ? ids : [...ids, id]) : ids.filter((other) => other !== id)));
  }

  /**
   * Books the checked courts through the booking progress modal (one modal for confirm, booking, charging and the
   * outcome). Afterwards the free slots are refreshed if anything changed.
   */
  protected async checkout(): Promise<void> {
    const selection = this.selected();
    if (!selection || !this.canBook()) {
      return;
    }
    const { date, slot } = selection;
    const courtIds = this.selectedIds();
    const slots = [{ start: slot.start, end: slot.end }];
    const plan = this.plan();
    const methods = this.payments.methods();
    const result = await this.progress.run({
      date,
      courts: courtIds.map((id) => ({ id, name: this.nameOf(id), slots, price: this.priceOf(id) * slots.length })),
      payment: {
        credits: plan.credits,
        cardAmount: plan.amount,
        method: methods.find((method) => method.default) ?? methods[0] ?? null,
      },
      methods,
      action: (paymentMethodId) =>
        this.bookings.bookMany({ courtIds, date, slots, ...(paymentMethodId !== null && { paymentMethodId }) }),
    });
    const changed = result.status === 'booked' || result.status === 'partial' || result.next === 'search';
    if (!changed) {
      return;
    }
    this.selected.set(null);
    void this.wallet.refreshBalance();
    void this.facade.refresh();
    if (result.next === 'bookings') {
      await this.router.navigateByUrl('/tabs/bookings');
    }
  }

  private nameOf(id: number): string {
    return this.courtCatalogue.courts().find((court) => court.id === id)?.name ?? `Pista ${id}`;
  }

  /** The court's own slot price when its schedule is known, else the slot's (lowest) price. */
  private priceOf(id: number): number {
    return this.courtCatalogue.schedules()[id]?.price ?? this.selected()?.slot.price ?? 0;
  }
}
