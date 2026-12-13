import { Injectable, computed, signal } from '@angular/core';

import { Club } from '../../shared/models';

const ACTIVE_CLUB_KEY = 'padel.activeClubId';

/**
 * The client's clubs and the active one, sent as `X-Club-Id` on every API request. The active club id is kept next
 * to the tokens so it survives an app restart; storage failures (e.g. private mode) only lose that memory.
 */
@Injectable({ providedIn: 'root' })
export class ActiveClubStore {
  private readonly _clubs = signal<Club[]>([]);
  private readonly _activeClubId = signal<number | null>(readActiveClubId());

  /** The active clubs the client belongs to, from `GET /auth/me` or a join. */
  readonly clubs = this._clubs.asReadonly();
  readonly activeClubId = this._activeClubId.asReadonly();
  readonly activeClub = computed(() => this._clubs().find((club) => club.id === this._activeClubId()) ?? null);

  /** Keeps the active club if it is still one of theirs, else selects their only club, else none. */
  setClubs(clubs: Club[]): void {
    this._clubs.set(clubs);
    const current = this._activeClubId();
    if (current !== null && clubs.some((club) => club.id === current)) {
      return;
    }
    this.store(clubs.length === 1 ? clubs[0].id : null);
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
      // Not remembered across restarts; the in-memory choice still applies.
    }
  }
}

function readActiveClubId(): number | null {
  try {
    const id = Number(localStorage.getItem(ACTIVE_CLUB_KEY) ?? NaN);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}
