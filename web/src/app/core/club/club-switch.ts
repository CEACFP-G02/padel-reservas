import { effect, inject, untracked } from '@angular/core';

import { ActiveClubStore } from './active-club.store';

/**
 * Calls `reset` whenever the active club changes after the caller was created (also when it is cleared on
 * logout), so state cached for one club is never shown in another. Call it in an injection context.
 */
export function whenClubSwitches(reset: () => void): void {
  const store = inject(ActiveClubStore);
  let last = store.activeClubId();
  effect(() => {
    const id = store.activeClubId();
    if (id !== last) {
      last = id;
      untracked(reset);
    }
  });
}
