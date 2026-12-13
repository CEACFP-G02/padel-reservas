import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { environment } from '../../../environments/environment';
import { ActiveClubStore } from './active-club.store';

export const CLUB_HEADER = 'X-Club-Id';

/** Sends the active club as `X-Club-Id` to our API; without one the backend uses its default club. */
export const clubInterceptor: HttpInterceptorFn = (req, next) => {
  const clubId = inject(ActiveClubStore).activeClubId();
  if (clubId === null || !req.url.startsWith(environment.apiBaseUrl)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { [CLUB_HEADER]: String(clubId) } }));
};
