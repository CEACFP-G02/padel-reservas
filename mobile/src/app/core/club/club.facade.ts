import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Club } from '../../shared/models';
import { AuthFacade } from '../auth/auth.facade';
import { ActiveClubStore } from './active-club.store';
import { ClubApi } from './club.api';

/** CLIENT use cases on clubs: list the public ones, join one, reload theirs and pick the active one. */
@Injectable({ providedIn: 'root' })
export class ClubFacade {
  private readonly api = inject(ClubApi);
  private readonly auth = inject(AuthFacade);
  private readonly store = inject(ActiveClubStore);

  private readonly _publicClubs = signal<Club[]>([]);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly clubs = this.store.clubs;
  readonly activeClubId = this.store.activeClubId;
  readonly activeClub = this.store.activeClub;
  readonly publicClubs = this._publicClubs.asReadonly();
  /** Public clubs the client does not belong to yet. */
  readonly joinable = computed(() => {
    const mine = new Set(this.store.clubs().map((club) => club.id));
    return this._publicClubs().filter((club) => !mine.has(club.id));
  });
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  /** UC: List the clubs open for sign-up (anonymous). */
  async listPublicClubs(): Promise<void> {
    await this.run('No se pudieron cargar los clubes.', async () => {
      this._publicClubs.set(await firstValueFrom(this.api.listPublicClubs()));
    });
  }

  /** UC: Reload the client's clubs (`GET /auth/me`), reconciling the active one. */
  async loadMyClubs(): Promise<void> {
    await this.run('No se pudieron cargar tus clubes.', () => this.auth.loadCurrentUser());
  }

  /** UC: Join another club. Resolves to false on failure, with `error` set. */
  async joinClub(id: number): Promise<boolean> {
    this._error.set(null);
    try {
      this.store.setClubs(await firstValueFrom(this.api.joinClub(id)));
      return true;
    } catch (error) {
      const gone = error instanceof HttpErrorResponse && error.status === 404;
      this._error.set(gone ? 'Ese club ya no está disponible.' : 'No se pudo unir al club. Inténtalo de nuevo.');
      return false;
    }
  }

  /** UC: Switch the active club. */
  select(id: number): void {
    this.store.select(id);
  }

  private async run(errorMessage: string, action: () => Promise<void>): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      await action();
    } catch {
      this._error.set(errorMessage);
    } finally {
      this._loading.set(false);
    }
  }
}
