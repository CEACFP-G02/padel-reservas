import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';

import { DashboardSummary, OccupancyItem } from '../../shared/models';
import { LineChartData } from '../../shared/ui/line-chart/line-chart';
import { StatsApi } from '../stats/stats.api';
import { lastMonthsRange, monthLabel, monthRange, todayIso } from '../stats/stats-dates.utils';
import { whenClubSwitches } from '../../core/club/club-switch';
import { DashboardApi } from './dashboard.api';

/** A month of the history and its occupancy (whole percent). */
export interface MonthHighlight {
  label: string;
  occupancy: number;
}

const HISTORY_MONTHS = 24;

/** Occupancy (0–1) as a percentage with one decimal. */
const percent = (occupancy: number) => Math.round(occupancy * 1000) / 10;

/** Booked / available over the items, as a whole percentage; null when nothing is available. */
function weightedPercent(items: OccupancyItem[]): number | null {
  const available = items.reduce((sum, item) => sum + item.availableSlots, 0);
  const booked = items.reduce((sum, item) => sum + item.bookedSlots, 0);
  return available > 0 ? Math.round((booked / available) * 100) : null;
}

/** OWNER use cases of the panel's landing page: today's KPIs and the occupancy charts. */
@Injectable({ providedIn: 'root' })
export class DashboardFacade {
  private readonly api = inject(DashboardApi);
  private readonly stats = inject(StatsApi);

  private readonly _summary = signal<DashboardSummary | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly summary = this._summary.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  private readonly _courtFilter = signal<number | null>(null);
  private readonly _monthItems = signal<OccupancyItem[] | null>(null);
  private readonly _historyItems = signal<OccupancyItem[] | null>(null);
  /** The day the charts were loaded on: later days of the month are gaps. */
  private readonly _loadedOn = signal(todayIso());
  private readonly _loadingCharts = signal(false);
  private readonly _chartError = signal<string | null>(null);

  /** Court of both charts; null = every active court. */
  readonly courtFilter = this._courtFilter.asReadonly();
  readonly loadingCharts = this._loadingCharts.asReadonly();
  readonly chartError = this._chartError.asReadonly();

  constructor() {
    whenClubSwitches(() => this.onClubSwitch());
  }

  /** Forgets the court filter and the charts of the previous club. */
  onClubSwitch(): void {
    this._courtFilter.set(null);
    this._monthItems.set(null);
    this._historyItems.set(null);
  }

  /** One point per day of the current month (percent); days after today are null gaps. */
  readonly monthSeries = computed<LineChartData | null>(() => {
    const items = this._monthItems();
    if (!items) {
      return null;
    }
    const today = this._loadedOn();
    return {
      labels: items.map((item) => String(Number(item.period.slice(8)))),
      series: [
        {
          name: 'Ocupación',
          values: items.map((item) => (item.period > today ? null : percent(item.occupancy))),
        },
      ],
    };
  });

  /** Occupancy of the month so far, weighted by available slots (whole percent). */
  readonly monthAverage = computed(() => {
    const items = this._monthItems();
    return items ? weightedPercent(items.filter((item) => item.period <= this._loadedOn())) : null;
  });

  /** One point per month of the last 24 (percent), labelled `nov 25`. */
  readonly historySeries = computed<LineChartData | null>(() => {
    const items = this._historyItems();
    return items
      ? {
          labels: items.map((item) => monthLabel(item.period)),
          series: [{ name: 'Ocupación', values: items.map((item) => percent(item.occupancy)) }],
        }
      : null;
  });

  /** Finished months with availability, for best and worst. */
  private readonly completeMonths = computed(() =>
    (this._historyItems() ?? []).filter(
      (item) => item.availableSlots > 0 && item.period < this._loadedOn().slice(0, 7),
    ),
  );
  readonly bestMonth = computed(() => this.highlight((a, b) => b.occupancy - a.occupancy));
  readonly worstMonth = computed(() => this.highlight((a, b) => a.occupancy - b.occupancy));

  /** UC: Get dashboard summary. */
  async getDashboardSummary(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      this._summary.set(await firstValueFrom(this.api.getSummary()));
    } catch {
      this._summary.set(null);
      this._error.set('No se pudo cargar el resumen.');
    } finally {
      this._loading.set(false);
    }
  }

  /** UC: View occupancy charts — this month by day and the last 24 months by month, both requests in parallel. */
  async loadOccupancyCharts(): Promise<void> {
    const now = new Date();
    const courtId = this._courtFilter() ?? undefined;
    const month = monthRange(now);
    const history = lastMonthsRange(now, HISTORY_MONTHS);
    this._loadedOn.set(todayIso());
    this._loadingCharts.set(true);
    this._chartError.set(null);
    try {
      const [byDay, byMonth] = await firstValueFrom(
        forkJoin([
          this.stats.occupancy({ ...month, groupBy: 'day', courtId }),
          this.stats.occupancy({ ...history, groupBy: 'month', courtId }),
        ]),
      );
      this._monthItems.set(byDay.items);
      this._historyItems.set(byMonth.items);
    } catch {
      this._monthItems.set(null);
      this._historyItems.set(null);
      this._chartError.set('No se pudieron cargar las estadísticas de ocupación.');
    } finally {
      this._loadingCharts.set(false);
    }
  }

  /** Filters both charts by a court (null = every active court) and reloads them. */
  setCourtFilter(courtId: number | null): Promise<void> {
    this._courtFilter.set(courtId);
    return this.loadOccupancyCharts();
  }

  private highlight(order: (a: OccupancyItem, b: OccupancyItem) => number): MonthHighlight | null {
    const [first] = [...this.completeMonths()].sort(order);
    return first
      ? { label: monthLabel(first.period), occupancy: Math.round(first.occupancy * 100) }
      : null;
  }
}
