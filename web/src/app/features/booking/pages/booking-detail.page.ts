import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, effect, inject, input, numberAttribute, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';

import { Booking, BookingStatus } from '../../../shared/models';
import { COURT_TYPE_LABELS } from '../../court/court-labels';
import { cancelledMessage } from '../booking-labels';
import { BookingFacade } from '../booking.facade';
import { BookingStatusChip } from '../components/booking-status-chip';
import { CancelBookingDialog } from './cancel-booking.dialog';
import { RescheduleBookingDialog } from './reschedule-booking.dialog';

const SNACK_DURATION = { duration: 4000 };

/** OWNER: one booking (GET /bookings/{id}) with its client, court, slots and amounts; cancel or reschedule it. */
@Component({
  selector: 'app-booking-detail-page',
  imports: [BookingStatusChip, MatButtonModule, MatIconModule, RouterLink, CurrencyPipe, DatePipe],
  template: `
    @if (facade.selected(); as booking) {
      <header class="page-header">
        <a matIconButton routerLink="/bookings" data-testid="back" aria-label="Volver a reservas">
          <mat-icon>arrow_back</mat-icon>
        </a>
        <h1 data-testid="title">Reserva #{{ booking.id }}</h1>
        <app-booking-status-chip [status]="booking.status" [refunded]="!!booking.refund" />
        <span class="spacer"></span>
        @if (booking.status === confirmed) {
          <button
            matButton="outlined"
            type="button"
            data-testid="reschedule"
            (click)="reschedule(booking)"
          >
            <mat-icon>edit_calendar</mat-icon> Reprogramar
          </button>
          <button
            matButton="filled"
            type="button"
            class="danger"
            data-testid="cancel"
            (click)="cancel(booking)"
          >
            <mat-icon>event_busy</mat-icon> Cancelar reserva
          </button>
        }
      </header>

      <div class="cards" [class.refreshing]="facade.detailLoading()">
        <section class="card" aria-labelledby="client-heading">
          <h2 id="client-heading"><mat-icon>person</mat-icon> Cliente</h2>
          <dl>
            <dt>Nombre</dt>
            <dd>
              <a data-testid="booking-client" [routerLink]="['/clients', booking.userId]">{{
                booking.userName
              }}</a>
            </dd>
            @if (facade.selectedClient(); as client) {
              <dt>Email</dt>
              <dd data-testid="client-email">{{ client.email }}</dd>
              @if (client.phone) {
                <dt>Teléfono</dt>
                <dd data-testid="client-phone">{{ client.phone }}</dd>
              }
            }
          </dl>
        </section>

        <section class="card" aria-labelledby="court-heading">
          <h2 id="court-heading"><mat-icon>sports_tennis</mat-icon> Pista y fecha</h2>
          <dl>
            <dt>Pista</dt>
            <dd>
              <span data-testid="court-name">{{ booking.courtName }}</span>
              @if (facade.selectedCourt(); as court) {
                <span class="muted kind" data-testid="court-kind"
                  >{{ typeLabels[court.type] }} · {{ court.indoor ? 'Cubierta' : 'Exterior' }}</span
                >
              }
            </dd>
            <dt>Fecha</dt>
            <dd class="date" data-testid="date">{{ booking.date | date: 'fullDate' }}</dd>
            <dt>Turnos</dt>
            <dd>
              <ul class="slots">
                @for (slot of booking.slots; track slot.start) {
                  <li data-testid="slot">
                    {{ slot.start }}–{{ slot.end }} · {{ slot.price | currency: 'EUR' }}
                  </li>
                }
              </ul>
            </dd>
          </dl>
        </section>

        <section class="card" aria-labelledby="payment-heading">
          <h2 id="payment-heading"><mat-icon>payments</mat-icon> Pago</h2>
          <dl>
            <dt>Total</dt>
            <dd class="total" data-testid="total">{{ booking.totalPrice | currency: 'EUR' }}</dd>
            <dt>Creada</dt>
            <dd data-testid="created-at">
              {{ booking.createdAt | date: "d 'de' MMMM 'de' y, HH:mm" }}
            </dd>
          </dl>
          @if (booking.refund; as refund) {
            <section class="refund" data-testid="refund" aria-labelledby="refund-heading">
              <h3 id="refund-heading">Reembolso</h3>
              <dl>
                <dt>Créditos devueltos</dt>
                <dd data-testid="refund-credits">{{ refund.credits }}</dd>
                <dt>Importe devuelto</dt>
                <dd data-testid="refund-amount">{{ refund.amount | currency: 'EUR' }}</dd>
                <dt>Referencia</dt>
                <dd data-testid="refund-reference" class="reference">
                  {{ refund.reference ?? '—' }}
                </dd>
                <dt>Fecha</dt>
                <dd data-testid="refunded-at">
                  {{ refund.refundedAt | date: "d 'de' MMMM 'de' y, HH:mm" }}
                </dd>
              </dl>
            </section>
          }
          @if (booking.status === cancelled) {
            <p class="cancelled-note" data-testid="cancelled-note">
              Reserva cancelada: sus turnos vuelven a estar libres.
            </p>
          }
        </section>
      </div>
    } @else if (facade.detailError() === 'not-found') {
      <div class="state" data-testid="not-found">
        <mat-icon>search_off</mat-icon>
        <h1>Reserva no encontrada</h1>
        <p class="muted">La reserva #{{ id() }} no existe.</p>
        <a matButton="filled" routerLink="/bookings" data-testid="not-found-back"
          >Volver a reservas</a
        >
      </div>
    } @else if (facade.detailError() === 'failed') {
      <div class="error" role="alert" data-testid="load-error">
        <mat-icon>error_outline</mat-icon>
        <span>No se pudo cargar la reserva.</span>
        <span class="spacer"></span>
        <button matButton type="button" data-testid="retry" (click)="load()">Reintentar</button>
      </div>
    } @else {
      <div aria-hidden="true">
        <span class="skeleton title" data-testid="skeleton"></span>
        <div class="cards">
          @for (card of skeletonCards; track card) {
            <span class="skeleton card-placeholder" data-testid="skeleton"></span>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .page-header h1 {
      margin: 0;
    }
    .danger {
      background: var(--mat-sys-error);
      color: var(--mat-sys-on-error);
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: var(--app-space-2);
      transition: opacity 150ms ease;
    }
    .cards.refreshing {
      opacity: 0.6;
    }
    .card {
      padding: var(--app-space-2) 20px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius);
      background: var(--mat-sys-surface-container-lowest);
      box-shadow: var(--app-shadow);
    }
    .card h2 {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 var(--app-space-2);
      font: var(--mat-sys-title-medium);
      font-weight: 600;
    }
    .card h2 mat-icon {
      color: var(--mat-sys-primary);
    }
    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 10px 16px;
      margin: 0;
    }
    dt {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-large);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .kind {
      display: block;
      font: var(--mat-sys-body-small);
    }
    .date::first-letter {
      text-transform: uppercase;
    }
    .slots {
      margin: 0;
      padding: 0;
      list-style: none;
      font-variant-numeric: tabular-nums;
    }
    .slots li + li {
      margin-top: 4px;
    }
    .total {
      font: var(--mat-sys-title-large);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .refund {
      margin-top: var(--app-space-2);
      padding-top: var(--app-space-2);
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .refund h3 {
      margin: 0 0 var(--app-space-1);
      font: var(--mat-sys-title-small);
    }
    .reference {
      font-family: ui-monospace, monospace;
      word-break: break-all;
    }
    .cancelled-note {
      margin: var(--app-space-2) 0 0;
      padding: 10px 12px;
      border-radius: var(--app-radius-sm);
      background: var(--app-warn-soft);
      color: var(--app-on-accent-soft);
      font: var(--mat-sys-body-medium);
    }
    .state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--app-space-1);
      padding: var(--app-space-4) var(--app-space-2);
      text-align: center;
    }
    .state mat-icon {
      width: 40px;
      height: 40px;
      font-size: 40px;
      color: var(--mat-sys-outline);
    }
    .state h1,
    .state p {
      margin: 0;
    }
    .skeleton.title {
      display: block;
      width: 240px;
      height: 32px;
      margin-bottom: var(--app-space-3);
    }
    .skeleton.card-placeholder {
      display: block;
      height: 200px;
    }
  `,
})
export class BookingDetailPage {
  protected readonly facade = inject(BookingFacade);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  readonly id = input.required({ transform: numberAttribute });

  protected readonly confirmed = BookingStatus.CONFIRMED;
  protected readonly cancelled = BookingStatus.CANCELLED;
  protected readonly typeLabels = COURT_TYPE_LABELS;
  protected readonly skeletonCards = [1, 2, 3];

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.facade.getBooking(id));
    });
  }

  protected load(): void {
    void this.facade.getBooking(this.id());
  }

  /**
   * A confirmed cancel tells the refund of the response (the facade already shows that booking); a rejected one
   * means the booking changed meanwhile, so it is re-read.
   */
  protected cancel(booking: Booking): void {
    const dialogRef = this.dialog.open<CancelBookingDialog, Booking, Booking>(CancelBookingDialog, {
      data: booking,
    });
    dialogRef.afterClosed().subscribe((cancelled) => {
      if (cancelled) {
        this.snackBar.open(cancelledMessage(cancelled.refund), 'OK', SNACK_DURATION);
      } else if (dialogRef.componentInstance?.failed?.()) {
        this.load();
      }
    });
  }

  protected reschedule(booking: Booking): void {
    this.dialog
      .open<RescheduleBookingDialog, Booking, Booking>(RescheduleBookingDialog, { data: booking })
      .afterClosed()
      .subscribe((moved) => {
        if (moved) {
          this.snackBar.open('Reserva reprogramada.', 'OK', SNACK_DURATION);
        }
      });
  }
}
