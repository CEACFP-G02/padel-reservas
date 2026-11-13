import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AuthFacade } from '../../core/auth/auth.facade';
import { User } from '../../shared/models';
import { ProfileApi } from './profile.api';

/** CLIENT use cases on the client's own profile. Failures set `error`; no method rejects. */
@Injectable({ providedIn: 'root' })
export class ProfileFacade {
  private readonly api = inject(ProfileApi);
  private readonly auth = inject(AuthFacade);

  private readonly _profile = signal<User | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly profile = this._profile.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  /** UC: Get current user (GET /auth/me), also published to the session. */
  async getCurrentUser(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const user = await firstValueFrom(this.api.getMe());
      this._profile.set(user);
      this.auth.setCurrentUser(user);
    } catch {
      this._error.set('No se pudo cargar tu perfil.');
    } finally {
      this._loading.set(false);
    }
  }
}
