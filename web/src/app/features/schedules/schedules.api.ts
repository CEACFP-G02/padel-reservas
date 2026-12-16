import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Court, PageResponse, Schedule, UpdateScheduleRequest } from '../../shared/models';
import { toHttpParams } from '../../shared/util/http-params';

/** Courts with their weekly schedules — see docs/api.md#courts--apiv1courts and #schedule--apiv1courtsidschedule. */
@Injectable({ providedIn: 'root' })
export class SchedulesApi {
  private readonly http = inject(HttpClient);

  /** Every active court, in one page large enough for a club. */
  listActiveCourts(): Observable<PageResponse<Court>> {
    return this.http.get<PageResponse<Court>>(`${environment.apiBaseUrl}/courts`, {
      params: toHttpParams({ active: true, size: 100 }),
    });
  }

  getSchedule(courtId: number): Observable<Schedule> {
    return this.http.get<Schedule>(this.scheduleUrl(courtId));
  }

  putSchedule(courtId: number, body: UpdateScheduleRequest): Observable<Schedule> {
    return this.http.put<Schedule>(this.scheduleUrl(courtId), body);
  }

  private scheduleUrl(courtId: number): string {
    return `${environment.apiBaseUrl}/courts/${courtId}/schedule`;
  }
}
