import {
  OverlayRef,
  createFlexibleConnectedPositionStrategy,
  createOverlayRef,
  createRepositionScrollStrategy,
} from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { CurrencyPipe } from '@angular/common';
import { Component, InjectionToken, Injector, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';

import { DayOfWeek, Schedule } from '../../../shared/models';
import { ConfirmDialog, ConfirmDialogData } from '../../../shared/ui/confirm-dialog/confirm.dialog';
import { DAY_LABELS } from '../../schedule/schedule-labels';
import { ScheduleError } from '../../schedule/schedule.facade';
import { MatrixRow, SchedulesFacade } from '../schedules.facade';
import { DayEditorDialog, DayEditorDialogData } from './day-editor.dialog';

/** The court row and the day of the clicked cell. */
export interface DayPopoverData {
  row: MatrixRow;
  day: DayOfWeek;
}

export const DAY_POPOVER_DATA = new InjectionToken<DayPopoverData>('DAY_POPOVER_DATA');

/** Handle to close an open popover. */
export class DayPopoverRef {
  constructor(private readonly overlayRef: OverlayRef) {}

  close(): void {
    this.overlayRef.dispose();
  }
}

const SNACK_DURATION = { duration: 4000 };

/**
 * Small card anchored to a cell: the day's ranges and price, with "Editar día" (day editor) and "Copiar a la
 * semana" (after confirming). Fades in; closes on an outside click or Escape.
 */
@Component({
  selector: 'app-day-popover',
  imports: [CurrencyPipe, MatButtonModule, MatIconModule],
  template: `
    <div class="popover" role="dialog" [attr.aria-label]="title">
      <h3 data-testid="title">{{ title }}</h3>
      <p class="ranges" data-testid="ranges">{{ rangesLine }}</p>
      @if (data.row.schedule; as schedule) {
        <p class="price" data-testid="price">
          {{ schedule.price | currency: 'EUR' }}/turno · {{ schedule.slotMinutes }} min
        </p>
      }
      <div class="actions">
        <button matButton="filled" type="button" data-testid="edit-day" (click)="editDay()">
          <mat-icon>edit</mat-icon> Editar día
        </button>
        <button matButton type="button" data-testid="copy-week" (click)="copyToWeek()">
          <mat-icon>content_copy</mat-icon> Copiar a la semana
        </button>
      </div>
    </div>
  `,
  styles: `
    .popover {
      min-width: 260px;
      padding: 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--app-radius);
      background: var(--mat-sys-surface-container-lowest);
      box-shadow: var(--app-shadow-lg);
      animation: popover-in 200ms cubic-bezier(0.2, 0, 0, 1);
    }
    h3 {
      margin: 0 0 6px;
      font: var(--mat-sys-title-small);
      font-weight: 700;
      color: var(--mat-sys-primary);
    }
    p {
      margin: 0 0 4px;
    }
    .price {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }
    @keyframes popover-in {
      from {
        opacity: 0;
        transform: translateY(-6px) scale(0.96);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .popover {
        animation-name: popover-fade;
      }
      @keyframes popover-fade {
        from {
          opacity: 0;
        }
      }
    }
  `,
})
export class DayPopover {
  private readonly facade = inject(SchedulesFacade);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly popoverRef = inject(DayPopoverRef);
  protected readonly data = inject(DAY_POPOVER_DATA);

  private readonly dayLabel = DAY_LABELS[this.data.day];
  private readonly ranges =
    this.data.row.days.find((cell) => cell.day === this.data.day)?.ranges ?? [];
  protected readonly title = `${this.data.row.court.name} · ${this.dayLabel}`;
  protected readonly rangesLine = this.ranges.length
    ? this.ranges.map((range) => `${range.open}–${range.close}`).join(' · ')
    : 'Cerrado';

  protected editDay(): void {
    this.popoverRef.close();
    const { court, schedule } = this.data.row;
    const data: DayEditorDialogData = {
      courtId: court.id,
      courtName: court.name,
      day: this.data.day,
      slotMinutes: schedule?.slotMinutes ?? 60,
      ranges: this.ranges,
    };
    this.dialog
      .open<DayEditorDialog, DayEditorDialogData, Schedule>(DayEditorDialog, { data })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.notify('Horario guardado.');
        }
      });
  }

  protected copyToWeek(): void {
    this.popoverRef.close();
    const { court } = this.data.row;
    const day = this.dayLabel.toLowerCase();
    const data: ConfirmDialogData = {
      title: 'Copiar a la semana',
      message: `¿Copiar el horario del ${day} a los 7 días de ${court.name}?`,
      confirmLabel: 'Copiar',
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data })
      .afterClosed()
      .subscribe(async (confirmed) => {
        if (!confirmed) {
          return;
        }
        try {
          await this.facade.copyDayToWeek(court.id, this.data.day);
          this.notify(`Horario del ${day} copiado a toda la semana.`);
        } catch (error) {
          this.notify(
            error instanceof ScheduleError ? error.message : 'No se pudo copiar el horario.',
          );
        }
      });
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'OK', SNACK_DURATION);
  }
}

/** Opens the day popover anchored below (or above) `anchor`; `injector` must reach the panel's MatDialog. */
export function openDayPopover(
  injector: Injector,
  anchor: HTMLElement,
  data: DayPopoverData,
): DayPopoverRef {
  const overlayRef = createOverlayRef(injector, {
    hasBackdrop: true,
    backdropClass: 'cdk-overlay-transparent-backdrop',
    scrollStrategy: createRepositionScrollStrategy(injector),
    positionStrategy: createFlexibleConnectedPositionStrategy(injector, anchor)
      .withPush(true)
      .withViewportMargin(8)
      .withPositions([
        { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 6 },
        { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -6 },
      ]),
  });
  const popoverRef = new DayPopoverRef(overlayRef);
  overlayRef.backdropClick().subscribe(() => popoverRef.close());
  overlayRef.keydownEvents().subscribe((event) => {
    if (event.key === 'Escape') {
      popoverRef.close();
    }
  });
  const portalInjector = Injector.create({
    parent: injector,
    providers: [
      { provide: DayPopoverRef, useValue: popoverRef },
      { provide: DAY_POPOVER_DATA, useValue: data },
    ],
  });
  overlayRef.attach(new ComponentPortal(DayPopover, null, portalInjector));
  return popoverRef;
}
