import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { DayOccupancy, IsoDate } from '../../shared/models';
import { StatsApi } from '../stats/stats.api';
import { addDays, todayIso } from '../stats/stats-dates.utils';

/** The day's headline figures. */
export interface OccupancyKpis {
  booked: number;
  free: number;
  /** Whole percentage, 0–100. */
  occupancy: number;
}

/** OWNER use case: occupancy of one day across every active court, slot by slot. */
@Injectable({ providedIn: 'root' })
export class OccupancyFacade {
  private readonly api = inject(StatsApi);

  private readonly _date = signal<IsoDate>(todayIso());
  private readonly _day = signal<DayOccupancy | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly date = this._date.asReadonly();
  readonly day = this._day.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  readonly kpis = computed<OccupancyKpis | null>(() => {
    const day = this._day();
    if (!day) {
      return null;
    }
    const { totalAvailable: available, totalBooked: booked } = day;
    return {
      booked,
      free: Math.max(available - booked, 0),
      occupancy: available > 0 ? Math.round((booked / available) * 100) : 0,
    };
  });

  /** UC: View the occupancy of a day. A slower answer for a day no longer selected is dropped. */
  async load(date: IsoDate): Promise<void> {
    this._date.set(date);
    this._loading.set(true);
    this._error.set(null);
    try {
      const day = await firstValueFrom(this.api.day(date));
      if (this._date() === date) {
        this._day.set(day);
      }
    } catch {
      if (this._date() === date) {
        this._day.set(null);
        this._error.set('No se pudo cargar la ocupación.');
      }
    } finally {
      if (this._date() === date) {
        this._loading.set(false);
      }
    }
  }

  nextDay(): Promise<void> {
    return this.load(addDays(this._date(), 1));
  }

  prevDay(): Promise<void> {
    return this.load(addDays(this._date(), -1));
  }

  today(): Promise<void> {
    return this.load(todayIso());
  }

  /** Reloads the selected day. */
  refresh(): Promise<void> {
    return this.load(this._date());
  }
}
