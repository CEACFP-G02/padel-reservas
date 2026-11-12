import { Component, Injector, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';

import { Schedule } from '../../../shared/models';
import { ConfirmDialog, ConfirmDialogData } from '../../../shared/ui/confirm-dialog/confirm.dialog';
import {
  ScheduleFormDialog,
  ScheduleFormDialogData,
} from '../../schedule/pages/schedule-form.dialog';
import { ApplyCourtDialog, ApplyCourtDialogData } from '../components/apply-court.dialog';
import { openDayPopover } from '../components/day-popover';
import { CellPick, ScheduleMatrix } from '../components/schedule-matrix';
import { MatrixRow, NO_TEMPLATE, SchedulesFacade, TemplateResult } from '../schedules.facade';

const SNACK_DURATION = { duration: 5000 };

const courtCount = (count: number) => `${count} ${count === 1 ? 'pista' : 'pistas'}`;
const names = (rows: { name: string }[]) => rows.map((court) => court.name).join(', ');

/** Spanish summary of applying the template. */
function resultMessage({ applied, failed }: TemplateResult): string {
  if (failed.length === 0) {
    return `Horario aplicado a ${courtCount(applied.length)}`;
  }
  if (applied.length === 0) {
    return `No se pudo aplicar la plantilla a: ${names(failed)}.`;
  }
  return `Horario aplicado a ${courtCount(applied.length)}. No se pudo aplicar a: ${names(failed)}.`;
}

/** Spanish summary of applying one court to the others. */
function courtResultMessage(source: string, { applied, failed }: TemplateResult): string {
  return failed.length === 0
    ? `Configuración de ${source} aplicada a ${courtCount(applied.length)}`
    : `Aplicada a ${courtCount(applied.length)} · falló en ${names(failed)}`;
}

/**
 * OWNER "Horarios": the weekly schedule of every court as a court × day matrix. A cell opens the day popover (edit
 * the day, copy it to the week), the pencil the week editor; a weekly template can be applied to every court.
 */
@Component({
  selector: 'app-schedule-matrix-page',
  imports: [ScheduleMatrix, MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <header class="page-header">
      <div class="titles">
        <h1>Horarios</h1>
        <p class="subtitle muted" data-testid="subtitle">
          Horario semanal de todas las pistas · haz clic en una celda para editar ese día
        </p>
      </div>
      <span class="spacer"></span>
      <span
        data-testid="apply-template-tip"
        [matTooltip]="facade.canApplyTemplate() ? '' : noTemplate"
        [matTooltipDisabled]="facade.canApplyTemplate()"
      >
        <button
          matButton="outlined"
          type="button"
          data-testid="apply-template"
          [disabled]="!facade.canApplyTemplate()"
          (click)="applyTemplate()"
        >
          Aplicar plantilla a todas
        </button>
      </span>
      <button matButton="filled" type="button" data-testid="new-template" (click)="editTemplate()">
        <mat-icon>add</mat-icon> Plantilla semanal
      </button>
    </header>

    @if (facade.error(); as error) {
      <div class="error" role="alert" data-testid="load-error">
        <p>{{ error }}</p>
        <button matButton type="button" data-testid="retry" (click)="reload()">
          <mat-icon>refresh</mat-icon> Reintentar
        </button>
      </div>
    }

    <div class="table-card">
      <app-schedule-matrix
        [rows]="facade.weekMatrix()"
        [loading]="facade.loading()"
        (cellClick)="openCell($event)"
        (editWeek)="editWeek($event)"
        (copyCourt)="applyCourt($event)"
      />
    </div>

    <div class="legend" data-testid="legend">
      <span class="key"><span class="swatch open"></span>Abierto</span>
      <span class="key"><span class="swatch closed"></span>Cerrado</span>
      <span class="key"><span class="swatch missing"></span>Sin horario</span>
      <span class="hint muted"
        >Escala 07h–23h en cada celda · un clic edita el día, el lápiz edita la semana</span
      >
    </div>
  `,
  styles: `
    .titles {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .subtitle {
      margin: 0;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 20px;
      margin-top: var(--app-space-2);
      font: var(--mat-sys-body-small);
    }
    .key {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .swatch {
      display: inline-block;
      width: 22px;
      height: 10px;
      border-radius: 5px;
      box-sizing: border-box;
    }
    .swatch.open {
      background: var(--mat-sys-primary);
    }
    .swatch.closed {
      background: var(--mat-sys-surface-container-high);
    }
    .swatch.missing {
      background: var(--app-accent-soft);
      border: 1px dashed var(--app-accent);
    }
  `,
})
export class ScheduleMatrixPage {
  protected readonly facade = inject(SchedulesFacade);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly injector = inject(Injector);
  protected readonly noTemplate = NO_TEMPLATE;

  constructor() {
    void this.facade.loadMatrix();
  }

  protected reload(): void {
    void this.facade.loadMatrix();
  }

  /** A court with schedule opens the day popover; one without opens the week editor to create it. */
  protected openCell({ row, day, anchor }: CellPick): void {
    if (row.missing) {
      this.editWeek(row);
      return;
    }
    openDayPopover(this.injector, anchor, { row, day });
  }

  protected editWeek(row: MatrixRow): void {
    const data: ScheduleFormDialogData = {
      courtId: row.court.id,
      courtName: row.court.name,
      schedule: row.schedule,
    };
    this.dialog
      .open<ScheduleFormDialog, ScheduleFormDialogData, Schedule>(ScheduleFormDialog, { data })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.notify('Horario guardado.');
        }
      });
  }

  protected editTemplate(): void {
    const data: ScheduleFormDialogData = { courtId: null, schedule: this.facade.template() };
    this.dialog
      .open<ScheduleFormDialog, ScheduleFormDialogData, Schedule>(ScheduleFormDialog, { data })
      .afterClosed()
      .subscribe((template) => {
        if (template) {
          this.facade.setTemplate(template);
          this.notify('Plantilla guardada');
        }
      });
  }

  protected applyTemplate(): void {
    const courts = this.facade.courts();
    const data: ConfirmDialogData = {
      title: 'Aplicar plantilla a todas',
      message: `Se sobrescribirá el horario de ${courtCount(courts.length)}: ${names(courts)}.`,
      confirmLabel: 'Aplicar',
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data })
      .afterClosed()
      .subscribe(async (confirmed) => {
        if (!confirmed) {
          return;
        }
        try {
          this.notify(resultMessage(await this.facade.applyTemplateToAll()));
        } catch (error) {
          this.notify(error instanceof Error ? error.message : 'No se pudo aplicar la plantilla.');
        }
      });
  }

  /** Makes every other court identical to this one (week, slot price and slot length), after confirming. */
  protected applyCourt(courtId: number): void {
    const source = this.facade.weekMatrix().find((row) => row.court.id === courtId);
    const targets = this.facade.courts().filter((court) => court.id !== courtId);
    if (!source) {
      return;
    }
    if (targets.length === 0) {
      this.notify('No hay otras pistas activas.');
      return;
    }
    const data: ApplyCourtDialogData = { source, targets };
    this.dialog
      .open<ApplyCourtDialog, ApplyCourtDialogData, boolean>(ApplyCourtDialog, { data })
      .afterClosed()
      .subscribe(async (confirmed) => {
        if (!confirmed) {
          return;
        }
        try {
          this.notify(
            courtResultMessage(source.court.name, await this.facade.applyCourtToAll(courtId)),
          );
        } catch (error) {
          this.notify(error instanceof Error ? error.message : 'No se pudo aplicar la pista.');
        }
      });
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'OK', SNACK_DURATION);
  }
}
