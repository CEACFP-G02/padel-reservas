import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';

import { LineChart } from '../../../shared/ui/line-chart/line-chart';
import { CourtFacade } from '../../court/court.facade';
import { DashboardFacade } from '../dashboard.facade';

/** OWNER landing page: today's KPIs as stat tiles, then this month's and the last 24 months' occupancy. */
@Component({
  selector: 'app-dashboard-page',
  imports: [
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatFormFieldModule,
    MatSelectModule,
    LineChart,
    CurrencyPipe,
    DecimalPipe,
    DatePipe,
  ],
  template: `
    <header class="page-header">
      <div>
        <h1>Resumen de hoy</h1>
        @if (facade.summary(); as summary) {
          <p class="date" data-testid="date">{{ summary.date | date: 'fullDate' }}</p>
        }
      </div>
      <span class="spacer"></span>
      <button
        matButton="outlined"
        (click)="load()"
        [disabled]="facade.loading()"
        data-testid="refresh"
      >
        <mat-icon>refresh</mat-icon> Actualizar
      </button>
    </header>

    @if (facade.loading()) {
      <mat-progress-bar mode="indeterminate" />
      @if (!facade.summary()) {
        <p class="muted">Cargando resumen…</p>
        <div class="stats" aria-hidden="true">
          @for (tile of skeletons; track tile) {
            <div class="skeleton stat-skeleton"></div>
          }
        </div>
      }
    }

    @if (facade.error(); as error) {
      <div class="error" role="alert" data-testid="load-error">
        <mat-icon>error_outline</mat-icon>
        <span>{{ error }}</span>
        <span class="spacer"></span>
        <button matButton (click)="load()" data-testid="retry">Reintentar</button>
      </div>
    }

    @if (facade.summary(); as summary) {
      <div class="stats">
        <mat-card appearance="outlined" class="stat teal" data-testid="stat">
          <mat-card-content>
            <span class="icon" aria-hidden="true"><mat-icon>sports_tennis</mat-icon></span>
            <span class="value" data-testid="stat-value">{{ summary.activeCourts }}</span>
            <span class="label" data-testid="stat-label">Pistas activas</span>
          </mat-card-content>
        </mat-card>
        <mat-card appearance="outlined" class="stat teal" data-testid="stat">
          <mat-card-content>
            <span class="icon" aria-hidden="true"><mat-icon>event_available</mat-icon></span>
            <span class="value" data-testid="stat-value">{{ summary.bookingsToday }}</span>
            <span class="label" data-testid="stat-label">Reservas hoy</span>
          </mat-card-content>
        </mat-card>
        <mat-card appearance="outlined" class="stat slate" data-testid="stat">
          <mat-card-content>
            <span class="icon" aria-hidden="true"><mat-icon>date_range</mat-icon></span>
            <span class="value" data-testid="stat-value">{{ summary.upcomingBookings }}</span>
            <span class="label" data-testid="stat-label">Próximos 7 días</span>
          </mat-card-content>
        </mat-card>
        <mat-card appearance="outlined" class="stat amber" data-testid="stat">
          <mat-card-content>
            <span class="icon" aria-hidden="true"><mat-icon>donut_large</mat-icon></span>
            <span class="value" data-testid="stat-value"
              >{{ summary.occupancyRate | number: '1.1-1' }} %</span
            >
            <span class="label" data-testid="stat-label">Ocupación hoy</span>
          </mat-card-content>
        </mat-card>
        <mat-card appearance="outlined" class="stat teal" data-testid="stat">
          <mat-card-content>
            <span class="icon" aria-hidden="true"><mat-icon>euro</mat-icon></span>
            <span class="value" data-testid="stat-value">{{
              summary.revenueToday | currency: 'EUR'
            }}</span>
            <span class="label" data-testid="stat-label">Ingresos hoy</span>
          </mat-card-content>
        </mat-card>
      </div>
    }

    <section class="charts" aria-label="Ocupación">
      <div class="charts-header">
        <h2>Ocupación</h2>
        <span class="spacer"></span>
        <mat-form-field subscriptSizing="dynamic" class="court-filter">
          <mat-label>Pista</mat-label>
          <mat-select
            data-testid="court-filter"
            [value]="facade.courtFilter() ?? allCourts"
            (valueChange)="filterBy($event)"
          >
            @for (option of courtOptions(); track option.id) {
              <mat-option [value]="option.id">{{ option.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>

      @if (facade.chartError(); as error) {
        <div class="error" role="alert" data-testid="chart-error">
          <mat-icon>error_outline</mat-icon>
          <span>{{ error }}</span>
          <span class="spacer"></span>
          <button matButton (click)="loadCharts()" data-testid="chart-retry">Reintentar</button>
        </div>
      }

      <div class="chart-grid">
        <mat-card appearance="outlined" class="chart-card">
          <mat-card-content>
            <h3 data-testid="month-title">Ocupación de este mes</h3>
            <p class="muted chart-subtitle" data-testid="month-subtitle">
              {{
                facade.monthAverage() === null
                  ? 'Sin turnos disponibles este mes'
                  : 'Media del mes: ' + facade.monthAverage() + ' %'
              }}
            </p>
            @if (facade.monthSeries(); as series) {
              <app-line-chart [data]="series" yFormat="percent" />
            } @else if (facade.loadingCharts()) {
              <div class="skeleton chart-skeleton" data-testid="chart-skeleton"></div>
            }
          </mat-card-content>
        </mat-card>

        <mat-card appearance="outlined" class="chart-card">
          <mat-card-content>
            <h3 data-testid="history-title">Evolución de la ocupación · últimos 24 meses</h3>
            <p class="muted chart-subtitle" data-testid="history-subtitle">
              {{ historySubtitle() }}
            </p>
            @if (facade.historySeries(); as series) {
              <app-line-chart [data]="series" yFormat="percent" />
            } @else if (facade.loadingCharts()) {
              <div class="skeleton chart-skeleton" data-testid="chart-skeleton"></div>
            }
          </mat-card-content>
        </mat-card>
      </div>
    </section>
  `,
  styles: `
    .date {
      margin: 4px 0 0;
      color: var(--mat-sys-on-surface-variant);
    }
    .date::first-letter {
      text-transform: uppercase;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: var(--app-space-2);
    }
    .stat {
      --tone: var(--mat-sys-primary);
      --tone-soft: var(--mat-sys-primary-container);
      --tone-on-soft: var(--mat-sys-on-primary-container);
      box-shadow: var(--app-shadow);
      border-top: 3px solid var(--tone);
    }
    .stat.amber {
      --tone: var(--app-accent);
      --tone-soft: var(--app-accent-soft);
      --tone-on-soft: var(--app-on-accent-soft);
    }
    .stat.slate {
      --tone: var(--mat-sys-on-surface-variant);
      --tone-soft: var(--app-neutral-soft);
      --tone-on-soft: var(--mat-sys-on-surface-variant);
    }
    mat-card-content {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: var(--app-space-3) !important;
    }
    .icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      margin-bottom: var(--app-space-1);
      border-radius: var(--app-radius-sm);
      background: var(--tone-soft);
      color: var(--tone-on-soft);
    }
    .value {
      font: var(--mat-sys-display-small);
      font-weight: 700;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }
    .label {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-title-small);
    }
    .stat-skeleton {
      height: 148px;
      border-radius: var(--app-radius);
    }
    .charts {
      margin-top: var(--app-space-4);
    }
    .charts-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--app-space-1);
      margin-bottom: var(--app-space-2);
    }
    .charts-header h2 {
      margin: 0;
    }
    .court-filter {
      width: 220px;
    }
    .chart-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
      gap: var(--app-space-2);
    }
    .chart-card {
      box-shadow: var(--app-shadow);
    }
    .chart-card h3 {
      margin: 0;
      font: var(--mat-sys-title-medium);
      font-weight: 600;
    }
    .chart-subtitle {
      margin: 4px 0 var(--app-space-2);
    }
    .chart-skeleton {
      height: 240px;
    }
  `,
})
export class DashboardPage {
  protected readonly facade = inject(DashboardFacade);
  private readonly courts = inject(CourtFacade);
  protected readonly skeletons = [1, 2, 3, 4, 5];

  /** Value of "Todas las pistas" (mat-select shows nothing for a null value). */
  protected readonly allCourts = 'all';

  /** "Todas las pistas" and every active court. */
  protected readonly courtOptions = computed(() => [
    { id: this.allCourts as number | 'all', name: 'Todas las pistas' },
    ...this.courts.activeCourts().map((court) => ({ id: court.id, name: court.name })),
  ]);

  protected readonly historySubtitle = computed(() => {
    const best = this.facade.bestMonth();
    const worst = this.facade.worstMonth();
    return best && worst
      ? `Mejor mes: ${best.label} (${best.occupancy} %) · Peor mes: ${worst.label} (${worst.occupancy} %)`
      : 'Todavía no hay meses completos';
  });

  constructor() {
    void this.courts.listCourts({ active: true, size: 100 });
    this.load();
    this.loadCharts();
  }

  protected load(): void {
    void this.facade.getDashboardSummary();
  }

  protected loadCharts(): void {
    void this.facade.loadOccupancyCharts();
  }

  protected filterBy(value: number | 'all'): void {
    void this.facade.setCourtFilter(value === this.allCourts ? null : value);
  }
}
