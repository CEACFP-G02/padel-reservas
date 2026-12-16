import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, forkJoin, map, of, throwError } from 'rxjs';

import { Court, DayOfWeek, Schedule } from '../../shared/models';
import { DAYS } from '../schedule/schedule-labels';
import { ScheduleError, scheduleErrorOf } from '../schedule/schedule.facade';
import { whenClubSwitches } from '../../core/club/club-switch';
import { DayRange, copyDay, rangesOf, replaceDay } from './schedule-matrix.utils';
import { SchedulesApi } from './schedules.api';

/** One court of the week matrix; `missing` when it has no schedule yet. */
export interface MatrixRow {
  court: Court;
  schedule: Schedule | null;
  missing: boolean;
  days: { day: DayOfWeek; ranges: DayRange[] }[];
}

/** Result of applying a template or a court to several courts: the courts saved and those that failed. */
export interface TemplateResult {
  applied: Court[];
  failed: Court[];
}

const LOAD_ERROR = 'No se pudieron cargar los horarios.';
export const NO_TEMPLATE = 'Crea primero una plantilla semanal';
export const NO_SOURCE_SCHEDULE = 'Esta pista no tiene horario';

/** OWNER use cases on the weekly schedules of every court (the Horarios matrix). */
@Injectable({ providedIn: 'root' })
export class SchedulesFacade {
  private readonly api = inject(SchedulesApi);

  private readonly _courts = signal<Court[]>([]);
  private readonly _schedules = signal<Record<number, Schedule | null>>({});
  private readonly _template = signal<Schedule | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly courts = this._courts.asReadonly();
  /** Each court's schedule; null when it has none yet. */
  readonly schedulesByCourtId = this._schedules.asReadonly();
  /** Weekly template kept for this session only (no backend). */
  readonly template = this._template.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly canApplyTemplate = computed(() => this._template() !== null);

  constructor() {
    whenClubSwitches(() => this.onClubSwitch());
  }

  /** Forgets the weekly template, made for the courts of the previous club. */
  onClubSwitch(): void {
    this._template.set(null);
  }

  readonly weekMatrix = computed<MatrixRow[]>(() =>
    this._courts().map((court) => {
      const schedule = this._schedules()[court.id] ?? null;
      return {
        court,
        schedule,
        missing: schedule === null,
        days: DAYS.map((day) => ({ day, ranges: rangesOf(schedule, day) })),
      };
    }),
  );

  /** UC: View the weekly schedule of every active court. A court without a schedule (404) is `missing`. */
  async loadMatrix(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const { content: courts } = await firstValueFrom(this.api.listActiveCourts());
      const schedules = courts.length
        ? await firstValueFrom(forkJoin(courts.map((court) => this.scheduleOrNull(court.id))))
        : [];
      this._courts.set(courts);
      this._schedules.set(Object.fromEntries(courts.map((court, i) => [court.id, schedules[i]])));
    } catch {
      this._courts.set([]);
      this._schedules.set({});
      this._error.set(LOAD_ERROR);
    } finally {
      this._loading.set(false);
    }
  }

  /** UC: Edit one day of a court's schedule (PUT of the full schedule). Rejects with a {@link ScheduleError}. */
  updateDay(courtId: number, day: DayOfWeek, ranges: DayRange[]): Promise<Schedule> {
    const schedule = this._schedules()[courtId];
    if (!schedule) {
      return Promise.reject(
        new ScheduleError('La pista aún no tiene horario: créalo primero con la semana completa.'),
      );
    }
    return this.saveWeek(courtId, replaceDay(schedule, day, ranges));
  }

  /** UC: Copy one day of a court's schedule to the whole week. Rejects with a {@link ScheduleError}. */
  copyDayToWeek(courtId: number, day: DayOfWeek): Promise<Schedule> {
    const schedule = this._schedules()[courtId];
    if (!schedule) {
      return Promise.reject(new ScheduleError('La pista aún no tiene horario.'));
    }
    return this.saveWeek(courtId, copyDay(schedule, day));
  }

  /** UC: Save a court's whole week (creates the schedule the first time). Rejects with a {@link ScheduleError}. */
  async saveWeek(courtId: number, schedule: Schedule): Promise<Schedule> {
    let saved: Schedule;
    try {
      saved = await firstValueFrom(this.api.putSchedule(courtId, schedule));
    } catch (error) {
      throw scheduleErrorOf(error);
    }
    this._schedules.update((schedules) => ({ ...schedules, [courtId]: saved }));
    return saved;
  }

  /** UC: Keep a weekly template for this session. */
  setTemplate(schedule: Schedule): void {
    this._template.set(schedule);
  }

  /** UC: Apply the template to every court, in parallel; resolves with the courts applied and those that failed. */
  async applyTemplateToAll(): Promise<TemplateResult> {
    const template = this._template();
    if (!template) {
      throw new ScheduleError(NO_TEMPLATE);
    }
    const result = await this.putToAll(this._courts(), template);
    this._schedules.update((schedules) => ({
      ...schedules,
      ...Object.fromEntries(result.applied.map((court) => [court.id, template])),
    }));
    return result;
  }

  /**
   * UC: Make every other court identical to one court: its week, slot price and slot length (all part of the
   * schedule, docs/api.md#schedule--apiv1courtsidschedule), one PUT per court in parallel. The source is never
   * written; the matrix is reloaded afterwards.
   */
  async applyCourtToAll(sourceCourtId: number): Promise<TemplateResult> {
    const source = this._schedules()[sourceCourtId];
    if (!source) {
      throw new ScheduleError(NO_SOURCE_SCHEDULE);
    }
    const { slotMinutes, price, weekdays } = source;
    const targets = this._courts().filter((court) => court.id !== sourceCourtId);
    const result = await this.putToAll(targets, { slotMinutes, price, weekdays });
    await this.loadMatrix();
    return result;
  }

  /** PUTs `schedule` to every court in parallel; a failed PUT only fails its own court. */
  private async putToAll(courts: Court[], schedule: Schedule): Promise<TemplateResult> {
    if (courts.length === 0) {
      return { applied: [], failed: [] };
    }
    const saved = await firstValueFrom(
      forkJoin(
        courts.map((court) =>
          this.api.putSchedule(court.id, schedule).pipe(
            map(() => true),
            catchError(() => of(false)),
          ),
        ),
      ),
    );
    return {
      applied: courts.filter((_, i) => saved[i]),
      failed: courts.filter((_, i) => !saved[i]),
    };
  }

  /** A court's schedule, or null when it has none yet (404); other failures propagate. */
  private scheduleOrNull(courtId: number) {
    return this.api.getSchedule(courtId).pipe(
      map((schedule): Schedule | null => schedule),
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 404
          ? of(null)
          : throwError(() => error),
      ),
    );
  }
}
