import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Court, CourtQuery, PageResponse, Schedule } from '../../shared/models';
import { toHttpParams } from '../../shared/util/http-params';

/** Read-only REST client for docs/api.md#courts--apiv1courts. */
@Injectable({ providedIn: 'root' })
export class CourtApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/courts`;

  list(query: CourtQuery = {}): Observable<PageResponse<Court>> {
    return this.http.get<PageResponse<Court>>(this.baseUrl, { params: toHttpParams(query) });
  }

  get(id: number): Observable<Court> {
    return this.http.get<Court>(`${this.baseUrl}/${id}`);
  }

  /** 404 when the court has no schedule yet (docs/api.md#schedule--apiv1courtsidschedule). */
  schedule(id: number): Observable<Schedule> {
    return this.http.get<Schedule>(`${this.baseUrl}/${id}/schedule`);
  }
}
