import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { DayOccupancy, IsoDate, OccupancyQuery, OccupancyStats } from '../../shared/models';
import { toHttpParams } from '../../shared/util/http-params';

/** REST client for `/stats` (OWNER) — see docs/api.md#stats--apiv1stats. */
@Injectable({ providedIn: 'root' })
export class StatsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/stats/occupancy`;

  occupancy(query: OccupancyQuery): Observable<OccupancyStats> {
    return this.http.get<OccupancyStats>(this.baseUrl, { params: toHttpParams(query) });
  }

  day(date: IsoDate): Observable<DayOccupancy> {
    return this.http.get<DayOccupancy>(`${this.baseUrl}/day`, { params: toHttpParams({ date }) });
  }
}
