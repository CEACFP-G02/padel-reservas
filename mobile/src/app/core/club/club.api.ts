import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Club } from '../../shared/models';

/** REST client for the clubs a client can pick or join (docs/api.md#clubs--apiv1clubs). */
@Injectable({ providedIn: 'root' })
export class ClubApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  /** Anonymous: the active clubs, to pick one when signing up. */
  listPublicClubs(): Observable<Club[]> {
    return this.http.get<Club[]>(`${this.baseUrl}/clubs/public`);
  }

  /** Joins a club (201, or 200 if already a member) and returns the client's active clubs. */
  joinClub(id: number): Observable<Club[]> {
    return this.http.post<Club[]>(`${this.baseUrl}/me/clubs/${id}`, null);
  }
}
