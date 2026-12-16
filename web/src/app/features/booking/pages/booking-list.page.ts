import { CurrencyPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';

import { Booking, BookingStatus } from '../../../shared/models';
import { toIsoDate } from '../../../shared/util/date';
import { cancelledMessage, refundSummary } from '../booking-labels';
import { BookingFacade } from '../booking.facade';
import { BookingStatusChip } from '../components/booking-status-chip';
import { CancelBookingDialog } from './cancel-booking.dialog';
import { RescheduleBookingDialog } from './reschedule-booking.dialog';

const SNACK_DURATION = { duration: 4000 };

@Component({
  selector: 'app-booking-list-page',
  imports: [
    MatTooltipModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatProgressBarModule,
    MatPaginatorModule,
    RouterLink,
    CurrencyPipe,
    BookingStatusChip,
  ],
  template: `
    <header class="page-header">
      <h1>Reservas</h1>
      <a matButton="filled" routerLink="/availability" data-testid="manual-booking">
        <mat-icon>add</mat-icon> Reserva manual
      </a>
    </header>

    <mat-form-field appearance="outline">
      <mat-label>Fecha</mat-label>
      <input matInput [matDatepicker]="picker" (dateChange)="filterByDate($event.value)" />
      <mat-datepicker-toggle matIconSuffix [for]="picker" />
      <mat-datepicker #picker />
    </mat-form-field>

    @if (facade.loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    <div class="table-card">
      <table mat-table [dataSource]="facade.bookings()">
        <ng-container matColumnDef="id">
          <th mat-header-cell *matHeaderCellDef>#</th>
          <td mat-cell *matCellDef="let b">
            <a [routerLink]="[b.id]">{{ b.id }}</a>
          </td>
        </ng-container>
        <ng-container matColumnDef="date">
          <th mat-header-cell *matHeaderCellDef>Fecha</th>
          <td mat-cell *matCellDef="let b">{{ b.date }}</td>
        </ng-container>
        <ng-container matColumnDef="court">
          <th mat-header-cell *matHeaderCellDef>Pista</th>
          <td mat-cell *matCellDef="let b">{{ b.courtName }}</td>
        </ng-container>
        <ng-container matColumnDef="client">
          <th mat-header-cell *matHeaderCellDef>Cliente</th>
          <td mat-cell *matCellDef="let b">
            <a data-testid="booking-client" [routerLink]="['/clients', b.userId]">{{
              b.userName
            }}</a>
          </td>
        </ng-container>
        <ng-container matColumnDef="status">
          <th mat-header-cell *matHeaderCellDef>Estado</th>
          <td mat-cell *matCellDef="let b">
            <span
              data-testid="status-tip"
              [matTooltip]="refundTip(b)"
              [matTooltipDisabled]="!b.refund"
            >
              <app-booking-status-chip [status]="b.status" [refunded]="!!b.refund" />
            </span>
          </td>
        </ng-container>
        <ng-container matColumnDef="totalPrice">
          <th mat-header-cell *matHeaderCellDef>Importe</th>
          <td mat-cell *matCellDef="let b">{{ b.totalPrice | currency: 'EUR' }}</td>
        </ng-container>
        <ng-container matColumnDef="actions">
          <th mat-header-cell *matHeaderCellDef></th>
          <td mat-cell *matCellDef="let b">
            <button
              matIconButton
              (click)="openReschedule(b)"
              [disabled]="b.status !== confirmed"
              aria-label="Reprogramar"
            >
              <mat-icon>edit_calendar</mat-icon>
            </button>
            <button
              matIconButton
              (click)="cancel(b)"
              [disabled]="b.status !== confirmed"
              aria-label="Cancelar"
            >
              <mat-icon>cancel</mat-icon>
            </button>
          </td>
        </ng-container>
        <tr mat-header-row *matHeaderRowDef="columns"></tr>
        <tr mat-row *matRowDef="let row; columns: columns"></tr>
      </table>
      <mat-paginator
        [length]="facade.page()?.totalElements ?? 0"
        [pageIndex]="facade.page()?.page ?? 0"
        [pageSize]="facade.page()?.size ?? 20"
        [pageSizeOptions]="[10, 20, 50]"
        (page)="changePage($event)"
      />
    </div>
  `,
})
export class BookingListPage {
  protected readonly facade = inject(BookingFacade);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly confirmed = BookingStatus.CONFIRMED;
  protected readonly columns = ['id', 'date', 'court', 'client', 'status', 'totalPrice', 'actions'];

  constructor() {
    void this.facade.listBookings();
  }

  protected filterByDate(date: Date | null): void {
    void this.facade.listBookings({
      ...this.facade.filters(),
      date: date ? toIsoDate(date) : undefined,
      page: 0,
    });
  }

  protected changePage(event: PageEvent): void {
    void this.facade.listBookings({
      ...this.facade.filters(),
      page: event.pageIndex,
      size: event.pageSize,
    });
  }

  protected openReschedule(booking: Booking): void {
    this.dialog
      .open<RescheduleBookingDialog, Booking, Booking>(RescheduleBookingDialog, { data: booking })
      .afterClosed()
      .subscribe((moved) => {
        if (moved) {
          this.snackBar.open('Reserva reprogramada.', 'OK', SNACK_DURATION);
        }
      });
  }

  /** What a cancelled row gave back, for its status tooltip; empty when nothing was refunded. */
  protected refundTip(booking: Booking): string {
    return booking.refund ? `Reembolsada: ${refundSummary(booking.refund)}` : '';
  }

  /**
   * The facade shows the cancelled booking of the response, whose refund the snackbar tells; a rejected cancel
   * means the list is stale, so it is reloaded.
   */
  protected cancel(booking: Booking): void {
    const dialogRef = this.dialog.open<CancelBookingDialog, Booking, Booking>(CancelBookingDialog, {
      data: booking,
    });
    dialogRef.afterClosed().subscribe((cancelled) => {
      if (cancelled) {
        this.snackBar.open(cancelledMessage(cancelled.refund), 'OK', SNACK_DURATION);
      } else if (dialogRef.componentInstance?.failed?.()) {
        void this.facade.listBookings(this.facade.filters());
      }
    });
  }
}
