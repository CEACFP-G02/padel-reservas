import { effect, inject, untracked } from '@angular/core';

import { ActiveClubStore } from './active-club.store';

/**
 * Calls `reset` whenever the active club changes (a switch, or sign out), so a facade drops what it cached for the
 * previous club. Call it in an injection context, e.g. a root service's constructor.
 */
export function onClubSwitch(reset: () => void): void {
  const store = inject(ActiveClubStore);
  let seen = store.activeClubId();
  effect(() => {
    const current = store.activeClubId();
    if (current !== seen) {
      seen = current;
      untracked(reset);
    }
  });
}

/**
 * For pages Ionic keeps alive: returns a check that is true once after each change of the active club, so
 * `ionViewWillEnter` reloads only when the data on screen belongs to another club.
 */
export function trackActiveClub(): () => boolean {
  const store = inject(ActiveClubStore);
  let seen = store.activeClubId();
  return () => {
    const current = store.activeClubId();
    if (current === seen) {
      return false;
    }
    seen = current;
    return true;
  };
}
