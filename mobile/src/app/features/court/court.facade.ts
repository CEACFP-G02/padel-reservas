import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { onClubSwitch } from '../../core/club/club-switch';
import { Court, Schedule } from '../../shared/models';
import { CourtApi } from './court.api';

/** A club has a handful of courts: one page holds them all. */
const ALL_COURTS = { active: true, size: 100 };

/** Resolves with the value, or `null` when the request fails (e.g. a court without a schedule yet). */
async function orNull<T>(source: Observable<T>): Promise<T | null> {
  try {
    return await firstValueFrom(source);
  } catch {
    return null;
  }
}

/** CLIENT use cases on courts (read-only catalogue). Failures set `error`; no method rejects. */
@Injectable({ providedIn: 'root' })
export class CourtFacade {
  private readonly api = inject(CourtApi);

  private readonly _courts = signal<Court[]>([]);
  private readonly _schedules = signal<Record<number, Schedule>>({});
  private readonly _selected = signal<Court | null>(null);
  private readonly _selectedSchedule = signal<Schedule | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _notFound = signal(false);

  readonly courts = this._courts.asReadonly();
  /** Schedule per court id, for the price chip; a court without one is missing. */
  readonly schedules = this._schedules.asReadonly();
  readonly selected = this._selected.asReadonly();
  readonly selectedSchedule = this._selectedSchedule.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  /** The last getCourt was a 404 (missing or inactive court). */
  readonly notFound = this._notFound.asReadonly();

  constructor() {
    onClubSwitch(() => this.reset());
  }

  /** UC: List courts — the active ones, then their schedules in parallel. */
  async listCourts(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    let courts: Court[];
    try {
      courts = (await firstValueFrom(this.api.list(ALL_COURTS))).content;
      this._courts.set(courts);
    } catch {
      this._error.set('No se pudieron cargar las pistas.');
      return;
    } finally {
      this._loading.set(false);
    }
    const schedules = await Promise.all(courts.map((court) => orNull(this.api.schedule(court.id))));
    this._schedules.set(
      Object.fromEntries(courts.flatMap((court, i) => (schedules[i] ? [[court.id, schedules[i]]] : []))),
    );
  }

  /** Drops the previous club's catalogue. */
  private reset(): void {
    this._courts.set([]);
    this._schedules.set({});
    this._selected.set(null);
    this._selectedSchedule.set(null);
    this._error.set(null);
    this._notFound.set(false);
  }

  /** Pull-to-refresh / retry. */
  refresh(): Promise<void> {
    return this.listCourts();
  }

  /** UC: Get court, with its schedule (price, slot length, opening hours). */
  async getCourt(id: number): Promise<void> {
    if (this._selected()?.id !== id) {
      this._selected.set(null);
      this._selectedSchedule.set(null);
    }
    this._loading.set(true);
    this._error.set(null);
    this._notFound.set(false);
    const [court, schedule] = await Promise.allSettled([
      firstValueFrom(this.api.get(id)),
      orNull(this.api.schedule(id)),
    ]);
    if (court.status === 'fulfilled') {
      this._selected.set(court.value);
      this._selectedSchedule.set(schedule.status === 'fulfilled' ? schedule.value : null);
    } else {
      const missing = court.reason instanceof HttpErrorResponse && court.reason.status === 404;
      this._selected.set(null);
      this._notFound.set(missing);
      this._error.set(missing ? 'Pista no encontrada.' : 'No se pudo cargar la pista.');
    }
    this._loading.set(false);
  }
}
