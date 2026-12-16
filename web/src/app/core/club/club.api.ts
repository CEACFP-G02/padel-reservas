import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Club, CreateClubRequest, UpdateClubRequest } from '../../shared/models';

/** REST client for `/clubs` — see docs/api.md#clubs--apiv1clubs. */
@Injectable({ providedIn: 'root' })
export class ClubApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/clubs`;

  listClubs(): Observable<Club[]> {
    return this.http.get<Club[]>(this.baseUrl);
  }

  createClub(body: CreateClubRequest): Observable<Club> {
    return this.http.post<Club>(this.baseUrl, body);
  }

  updateClub(id: number, body: UpdateClubRequest): Observable<Club> {
    return this.http.patch<Club>(`${this.baseUrl}/${id}`, body);
  }
}
