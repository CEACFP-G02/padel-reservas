import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { User } from '../../shared/models';

/** Own profile via `GET /auth/me` (docs/api.md#auth--apiv1auth). */
@Injectable({ providedIn: 'root' })
export class ProfileApi {
  private readonly http = inject(HttpClient);
  private readonly meUrl = `${environment.apiBaseUrl}/auth/me`;

  getMe(): Observable<User> {
    return this.http.get<User>(this.meUrl);
  }
}
