import { EnvironmentProviders, inject, provideAppInitializer } from '@angular/core';
import { Router } from '@angular/router';

import { ActiveClubStore } from '../club/active-club.store';
import { AuthFacade } from './auth.facade';

/**
 * Restores the profile (name, email) and the clubs of a stored session at startup, so they show after the app is
 * reopened and not only right after login. Does not block bootstrap: the tabs open with the stored active club, and
 * if that club is no longer one of theirs (and they have several) the client is sent to choose one. A failed request
 * is left to the interceptor and guard.
 */
export function provideCurrentUserOnStartup(): EnvironmentProviders {
  return provideAppInitializer(() => {
    const auth = inject(AuthFacade);
    const clubs = inject(ActiveClubStore);
    const router = inject(Router);
    if (auth.isAuthenticated()) {
      auth
        .loadCurrentUser()
        .catch(() => undefined)
        .then(() => {
          if (auth.currentUser() && clubs.activeClubId() === null && router.url.startsWith('/tabs')) {
            void router.navigateByUrl('/choose-club');
          }
        });
    }
  });
}
