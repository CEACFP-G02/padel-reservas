import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AuthFacade } from '../../core/auth/auth.facade';
import { ApiError, UpdateProfileRequest, User } from '../../shared/models';
import { NAME_ERROR, PHONE_ERROR } from './profile-rules';
import { ProfileApi } from './profile.api';

export type ProfileField = 'name' | 'phone';

/** The form's values: a blank phone means no phone. */
export interface ProfileForm {
  name: string;
  phone: string;
}

/** `fieldErrors` (Spanish) go under each field; `error` is any other failure. */
export interface ProfileSaveResult {
  saved: boolean;
  fieldErrors: Partial<Record<ProfileField, string>>;
  error: string | null;
}

const FIELD_ERRORS: Record<ProfileField, string> = { name: NAME_ERROR, phone: PHONE_ERROR };
const SAVE_FAILED = 'No se pudo guardar tu perfil.';

/** CLIENT use cases on the client's own profile. Failures set `error`; no method rejects. */
@Injectable({ providedIn: 'root' })
export class ProfileFacade {
  private readonly api = inject(ProfileApi);
  private readonly auth = inject(AuthFacade);

  private readonly _profile = signal<User | null>(null);
  private readonly _loading = signal(false);
  private readonly _saving = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly profile = this._profile.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly saving = this._saving.asReadonly();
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

  /**
   * UC: Update own profile (PATCH /auth/me). Sends only what changed from the loaded profile — trimmed, a blank
   * phone as `null` to clear it — and publishes the updated user to the session. Never rejects.
   */
  async updateProfile(form: ProfileForm): Promise<ProfileSaveResult> {
    const changes = this.changesFrom(form);
    if (!Object.keys(changes).length) {
      return { saved: true, fieldErrors: {}, error: null };
    }
    this._saving.set(true);
    try {
      const user = await firstValueFrom(this.api.updateMe(changes));
      this._profile.set(user);
      this.auth.setCurrentUser(user);
      return { saved: true, fieldErrors: {}, error: null };
    } catch (err) {
      return failureOf(err);
    } finally {
      this._saving.set(false);
    }
  }

  private changesFrom(form: ProfileForm): UpdateProfileRequest {
    const current = this._profile();
    const name = form.name.trim();
    const phone = form.phone.trim() || null;
    return {
      ...(name !== current?.name && { name }),
      ...(phone !== (current?.phone ?? null) && { phone }),
    };
  }
}

/** A validation 400 names the wrong fields; anything else is a general error. */
function failureOf(err: unknown): ProfileSaveResult {
  const serverErrors = err instanceof HttpErrorResponse && err.status === 400
    ? ((err.error as ApiError | null)?.fieldErrors ?? {})
    : {};
  const fieldErrors: Partial<Record<ProfileField, string>> = {};
  for (const field of Object.keys(FIELD_ERRORS) as ProfileField[]) {
    if (field in serverErrors) {
      fieldErrors[field] = FIELD_ERRORS[field];
    }
  }
  return Object.keys(fieldErrors).length
    ? { saved: false, fieldErrors, error: null }
    : { saved: false, fieldErrors: {}, error: SAVE_FAILED };
}
