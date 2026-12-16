import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { environment } from '../../../environments/environment';
import { ActiveClubStore } from './active-club.store';

/**
 * Adds `X-Club-Id: <active club>` to requests sent to our API, with or without a token. Listed after the JWT
 * interceptor, so a request it retries after refreshing the token still carries the header.
 */
export const clubInterceptor: HttpInterceptorFn = (req, next) => {
  const clubId = inject(ActiveClubStore).activeClubId();
  if (clubId === null || !req.url.startsWith(environment.apiBaseUrl)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { 'X-Club-Id': String(clubId) } }));
};
