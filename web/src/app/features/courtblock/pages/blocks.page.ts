import { DatePipe, formatDate } from '@angular/common';
import { Component, LOCALE_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

import { CourtBlock } from '../../../shared/models';
import { ConfirmDialog, ConfirmDialogData } from '../../../shared/ui/confirm-dialog/confirm.dialog';
import { toIsoDate } from '../../../shared/util/date';
import { CourtFacade } from '../../court/court.facade';
import { CourtBlockError, CourtBlockFacade } from '../courtblock.facade';
import { BlockFormDialog, BlockFormDialogData } from './block-form.dialog';

const SNACK_DURATION = { duration: 4000 };

/** `YYYY-MM-DDTHH:mm` in local time, comparable as a string with a block's date and end. */
const localNow = () => {
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return `${toIsoDate(now)}T${time}`;
};

/** Maintenance blocks across every active court: list (upcoming, or all), add on any court and remove. */
@Component({
  selector: 'app-blocks-page',
  imports: [
    MatTableModule,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressBarModule,
    MatTooltipModule,
    DatePipe,
  ],
  template: `
    <header class="page-header">
      <h1>Bloqueos</h1>
      <span class="spacer"></span>
      <button matButton="filled" (click)="openCreate()" data-testid="create">
        <mat-icon>block</mat-icon> Nuevo bloqueo
      </button>
    </header>

    <mat-checkbox
      data-testid="show-past"
      [checked]="showPast()"
      (change)="showPast.set($event.checked)"
    >
      Mostrar también los pasados
    </mat-checkbox>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (courts.error() ?? facade.error(); as error) {
      <p class="error" role="alert" data-testid="list-error">{{ error }}</p>
    }

    <div class="table-card">
      <table mat-table [dataSource]="rows()">
        <ng-container matColumnDef="court">
          <th mat-header-cell *matHeaderCellDef>Pista</th>
          <td mat-cell *matCellDef="let block" class="court">{{ courtName(block.courtId) }}</td>
        </ng-container>
        <ng-container matColumnDef="date">
          <th mat-header-cell *matHeaderCellDef>Fecha</th>
          <td mat-cell *matCellDef="let block" class="date">{{ block.date | date: 'fullDate' }}</td>
        </ng-container>
        <ng-container matColumnDef="range">
          <th mat-header-cell *matHeaderCellDef>Horario</th>
          <td mat-cell *matCellDef="let block">{{ block.start }} – {{ block.end }}</td>
        </ng-container>
        <ng-container matColumnDef="reason">
          <th mat-header-cell *matHeaderCellDef>Motivo</th>
          <td mat-cell *matCellDef="let block">{{ block.reason ?? '—' }}</td>
        </ng-container>
        <ng-container matColumnDef="actions">
          <th mat-header-cell *matHeaderCellDef>
            <span class="cdk-visually-hidden">Acciones</span>
          </th>
          <td mat-cell *matCellDef="let block">
            <button
              matIconButton
              (click)="remove(block)"
              data-testid="remove"
              aria-label="Quitar bloqueo"
              matTooltip="Quitar bloqueo"
            >
              <mat-icon>delete</mat-icon>
            </button>
          </td>
        </ng-container>
        <tr mat-header-row *matHeaderRowDef="columns"></tr>
        <tr
          mat-row
          *matRowDef="let row; columns: columns"
          data-testid="block-row"
          [class.past]="isPast(row)"
        ></tr>
        <tr class="mat-mdc-row" *matNoDataRow>
          <td class="mat-mdc-cell empty" [attr.colspan]="columns.length">
            {{
              loading()
                ? 'Cargando bloqueos…'
                : showPast()
                  ? 'No hay bloqueos en ninguna pista.'
                  : 'No hay bloqueos próximos en ninguna pista.'
            }}
          </td>
        </tr>
      </table>
    </div>
  `,
  styles: `
    mat-checkbox {
      display: block;
      margin-bottom: var(--app-space-1);
    }
    .court {
      font-weight: 600;
    }
    .date::first-letter {
      text-transform: uppercase;
    }
    tr.past {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class BlocksPage {
  protected readonly facade = inject(CourtBlockFacade);
  protected readonly courts = inject(CourtFacade);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly locale = inject(LOCALE_ID);
  protected readonly columns = ['court', 'date', 'range', 'reason', 'actions'];
  protected readonly showPast = signal(false);
  protected readonly loading = computed(() => this.courts.loading() || this.facade.loading());

  private readonly names = computed(
    () => new Map(this.courts.activeCourts().map((court) => [court.id, court.name])),
  );

  /** Upcoming blocks first (soonest first), then the past ones (most recent first). */
  protected readonly rows = computed(() => {
    const now = localNow();
    const blocks = this.facade.blocks();
    const upcoming = blocks.filter((block) => !this.isPast(block, now));
    const past = blocks.filter((block) => this.isPast(block, now)).reverse();
    return [...upcoming, ...past];
  });

  constructor() {
    void this.courts.listCourts({ active: true, size: 100 });
    effect(() => {
      const courtIds = this.courts.activeCourts().map((court) => court.id);
      const range = this.showPast() ? {} : { from: toIsoDate(new Date()) };
      untracked(() => void this.facade.listBlocksOfCourts(courtIds, range));
    });
  }

  protected courtName(courtId: number): string {
    return this.names().get(courtId) ?? `Pista ${courtId}`;
  }

  protected isPast(block: CourtBlock, now = localNow()): boolean {
    return `${block.date}T${block.end}` <= now;
  }

  protected openCreate(): void {
    const data: BlockFormDialogData = { courts: this.courts.activeCourts() };
    this.dialog
      .open<BlockFormDialog, BlockFormDialogData, CourtBlock>(BlockFormDialog, { data })
      .afterClosed()
      .subscribe((block) => {
        if (block) {
          this.notify('Bloqueo creado.');
          void this.facade.refresh();
        }
      });
  }

  protected remove(block: CourtBlock): void {
    const data: ConfirmDialogData = {
      title: 'Quitar bloqueo',
      message: `Se quitará el bloqueo de ${this.courtName(block.courtId)} del ${formatDate(block.date, 'fullDate', this.locale)} (${block.start} – ${block.end}) y esos turnos volverán a estar disponibles.`,
      confirmLabel: 'Quitar',
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data })
      .afterClosed()
      .subscribe(async (confirmed) => {
        if (!confirmed) {
          return;
        }
        try {
          await this.facade.removeBlock(block.id);
          this.notify('Bloqueo quitado.');
        } catch (error) {
          this.notify(
            error instanceof CourtBlockError ? error.message : 'No se pudo quitar el bloqueo.',
          );
        }
        await this.facade.refresh();
      });
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'OK', SNACK_DURATION);
  }
}
