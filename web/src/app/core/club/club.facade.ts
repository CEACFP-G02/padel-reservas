import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { ApiError, Club, CreateClubRequest, UpdateClubRequest } from '../../shared/models';
import { ActiveClubStore } from './active-club.store';
import { ClubApi } from './club.api';

export type ClubField = 'name';

/** A failed club write, with Spanish messages for the form. */
export class ClubError extends Error {
  constructor(
    message: string,
    readonly fieldErrors: Partial<Record<ClubField, string>> = {},
  ) {
    super(message);
  }
}

const DUPLICATE_NAME = 'Ya existe un club con ese nombre.';

/** Maps the documented errors (docs/api.md#clubs--apiv1clubs) to Spanish. */
function clubErrorOf(error: unknown): ClubError {
  const status = error instanceof HttpErrorResponse ? error.status : undefined;
  const body = error instanceof HttpErrorResponse ? (error.error as ApiError | null) : null;
  if (status === 409) {
    return /default club/i.test(body?.message ?? '')
      ? new ClubError('El club principal no se puede desactivar.')
      : new ClubError(DUPLICATE_NAME, { name: DUPLICATE_NAME });
  }
  if (status === 404) {
    return new ClubError('El club ya no existe.');
  }
  if (status === 400) {
    const fieldErrors: Partial<Record<ClubField, string>> =
      body?.fieldErrors && 'name' in body.fieldErrors
        ? { name: 'El nombre es obligatorio (máximo 100 caracteres).' }
        : {};
    return new ClubError('Revisa los datos del club.', fieldErrors);
  }
  return new ClubError('No se pudo guardar el club.');
}

/** OWNER use cases on clubs, and the club the panel works on. */
@Injectable({ providedIn: 'root' })
export class ClubFacade {
  private readonly api = inject(ClubApi);
  private readonly store = inject(ActiveClubStore);

  private readonly _loading = signal(false);
  private readonly _loaded = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly clubs = this.store.clubs;
  readonly activeClubId = this.store.activeClubId;
  readonly activeClub = this.store.activeClub;
  readonly loading = this._loading.asReadonly();
  /** True once the first load finished, whether it worked or not. */
  readonly loaded = this._loaded.asReadonly();
  readonly error = this._error.asReadonly();

  /** UC: List clubs (every club, active or not). The store then settles the active club. */
  async loadClubs(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      this.store.setClubs(await firstValueFrom(this.api.listClubs()));
    } catch {
      this._error.set('No se pudieron cargar los clubes.');
    } finally {
      this._loading.set(false);
      this._loaded.set(true);
    }
  }

  /** UC: Choose the club the panel works on. */
  select(id: number): void {
    this.store.select(id);
  }

  /** UC: Create club. Rejects with a {@link ClubError}. */
  async createClub(request: CreateClubRequest): Promise<Club> {
    const club = await this.write(this.api.createClub(request));
    await this.loadClubs();
    return club;
  }

  /**
   * UC: Update club (rename, activate or deactivate). The list is reloaded, so deactivating the active club
   * moves the panel to another active one. Rejects with a {@link ClubError}.
   */
  async updateClub(id: number, request: UpdateClubRequest): Promise<Club> {
    const club = await this.write(this.api.updateClub(id, request));
    await this.loadClubs();
    return club;
  }

  private async write<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } catch (error) {
      throw clubErrorOf(error);
    }
  }
}
