import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { ActiveClubStore } from './active-club.store';

/**
 * Runs after clientGuard: the tabs need an active club, else the client chooses one. On a cold start the stored
 * club lets them through while `GET /auth/me` verifies it in the background.
 */
export const clubGuard: CanActivateFn = () =>
  inject(ActiveClubStore).activeClubId() !== null || inject(Router).createUrlTree(['/choose-club']);
