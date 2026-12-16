import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ClubFacade } from '../../../core/club/club.facade';
import { Club } from '../../../shared/models';
import { ClubFormDialog } from './club-form.dialog';

const SNACK_DURATION = { duration: 4000 };

/** Every club of the deployment, active or not: create, rename, activate and deactivate them. */
@Component({
  selector: 'app-club-list-page',
  imports: [MatTableModule, MatButtonModule, MatIconModule, MatProgressBarModule, MatTooltipModule],
  template: `
    <header class="page-header">
      <h1>Clubes</h1>
      <span class="spacer"></span>
      <button matButton="outlined" (click)="facade.loadClubs()" data-testid="refresh">
        <mat-icon>refresh</mat-icon> Actualizar
      </button>
      <button matButton="filled" (click)="openCreate()" data-testid="create">
        <mat-icon>add</mat-icon> Nuevo club
      </button>
    </header>

    @if (facade.loading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (facade.error(); as error) {
      <p class="error" role="alert" data-testid="list-error">{{ error }}</p>
    }

    <div class="table-card">
      <table mat-table [dataSource]="facade.clubs()">
        <ng-container matColumnDef="name">
          <th mat-header-cell *matHeaderCellDef>Nombre</th>
          <td mat-cell *matCellDef="let club">
            {{ club.name }}
            @if (club.id === facade.activeClubId()) {
              <span class="in-use">En uso</span>
            }
          </td>
        </ng-container>
        <ng-container matColumnDef="active">
          <th mat-header-cell *matHeaderCellDef>Estado</th>
          <td mat-cell *matCellDef="let club" [class.inactive]="!club.active">
            {{ club.active ? 'Activo' : 'Inactivo' }}
          </td>
        </ng-container>
        <ng-container matColumnDef="actions">
          <th mat-header-cell *matHeaderCellDef>
            <span class="cdk-visually-hidden">Acciones</span>
          </th>
          <td mat-cell *matCellDef="let club">
            <button
              matIconButton
              (click)="openEdit(club)"
              data-testid="edit"
              aria-label="Editar"
              matTooltip="Editar"
            >
              <mat-icon>edit</mat-icon>
            </button>
          </td>
        </ng-container>
        <tr mat-header-row *matHeaderRowDef="columns"></tr>
        <tr mat-row *matRowDef="let row; columns: columns" data-testid="club-row"></tr>
        <tr class="mat-mdc-row" *matNoDataRow>
          <td class="mat-mdc-cell empty" [attr.colspan]="columns.length">
            {{ facade.loading() ? 'Cargando clubes…' : 'Todavía no hay clubes.' }}
          </td>
        </tr>
      </table>
    </div>
  `,
  styles: `
    .in-use {
      margin-left: 8px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
      font: var(--mat-sys-label-small);
    }
  `,
})
export class ClubListPage {
  protected readonly facade = inject(ClubFacade);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly columns = ['name', 'active', 'actions'];

  constructor() {
    void this.facade.loadClubs();
  }

  protected openCreate(): void {
    this.openForm(null, (saved) => `Club «${saved.name}» creado.`);
  }

  protected openEdit(club: Club): void {
    this.openForm(club, (saved) => `Club «${saved.name}» actualizado.`);
  }

  /** The facade already reloaded the clubs (and settled the active one) when the modal saved. */
  private openForm(club: Club | null, success: (saved: Club) => string): void {
    this.dialog
      .open<ClubFormDialog, Club | null, Club>(ClubFormDialog, { data: club })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.snackBar.open(success(saved), 'OK', SNACK_DURATION);
        }
      });
  }
}
