import { Injectable, computed, signal } from '@angular/core';

import { Club } from '../../shared/models';

export const ACTIVE_CLUB_KEY = 'padel.activeClubId';

/**
 * The owner's clubs and the one the panel works on (sent as `X-Club-Id`). The active club is remembered across
 * reloads; it is always an active club of the list once the list is known.
 */
@Injectable({ providedIn: 'root' })
export class ActiveClubStore {
  private readonly _clubs = signal<Club[]>([]);
  private readonly _activeClubId = signal<number | null>(readActiveClubId());

  readonly clubs = this._clubs.asReadonly();
  readonly activeClubId = this._activeClubId.asReadonly();
  readonly activeClub = computed(
    () => this._clubs().find((club) => club.id === this._activeClubId()) ?? null,
  );

  /** Keeps the current club if it is still listed and active; otherwise the first active club, or none. */
  setClubs(clubs: Club[]): void {
    this._clubs.set(clubs);
    const current = clubs.find((club) => club.id === this._activeClubId() && club.active);
    this.store(current?.id ?? clubs.find((club) => club.active)?.id ?? null);
  }

  select(id: number): void {
    this.store(id);
  }

  clear(): void {
    this._clubs.set([]);
    this.store(null);
  }

  private store(id: number | null): void {
    this._activeClubId.set(id);
    try {
      if (id === null) {
        localStorage.removeItem(ACTIVE_CLUB_KEY);
      } else {
        localStorage.setItem(ACTIVE_CLUB_KEY, String(id));
      }
    } catch {
      // Storage unavailable: the club is simply not remembered after a reload.
    }
  }
}

function readActiveClubId(): number | null {
  try {
    const id = Number(localStorage.getItem(ACTIVE_CLUB_KEY));
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}
