import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { environment } from '../../../environments/environment';
import { AuthFacade } from '../../core/auth/auth.facade';
import { Role, User } from '../../shared/models';
import { ProfileFacade } from './profile.facade';

describe('ProfileFacade', () => {
  const me = `${environment.apiBaseUrl}/auth/me`;
  const user: User = { id: 42, name: 'Ana López', email: 'ana@padel.test', phone: '600000000', role: Role.CLIENT };

  let facade: ProfileFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    facade = TestBed.inject(ProfileFacade);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts with no profile loaded', () => {
    expect(facade.profile()).toBeNull();
    expect(facade.loading()).toBe(false);
    expect(facade.error()).toBeNull();
  });

  it('getCurrentUser loads /auth/me and publishes it to AuthFacade', async () => {
    const loading = facade.getCurrentUser();
    expect(facade.loading()).toBe(true);
    const req = http.expectOne(me);
    expect(req.request.method).toBe('GET');
    req.flush(user);
    await loading;

    expect(facade.profile()).toEqual(user);
    expect(TestBed.inject(AuthFacade).currentUser()).toEqual(user);
    expect(facade.loading()).toBe(false);
  });

  it('getCurrentUser sets a Spanish error on failure and never rejects', async () => {
    const loading = facade.getCurrentUser();
    http.expectOne(me).flush(null, { status: 500, statusText: 'Error' });
    await expect(loading).resolves.toBeUndefined();

    expect(facade.profile()).toBeNull();
    expect(facade.error()).toBe('No se pudo cargar tu perfil.');
    expect(facade.loading()).toBe(false);
  });

  describe('updateProfile', () => {
    async function loaded(): Promise<void> {
      const loading = facade.getCurrentUser();
      http.expectOne(me).flush(user);
      await loading;
    }

    it('sends only the changed fields and publishes the updated user', async () => {
      await loaded();
      const auth = TestBed.inject(AuthFacade);

      const saving = facade.updateProfile({ name: '  Ana López Ruiz ', phone: '600000000' });
      expect(facade.saving()).toBe(true);
      const req = http.expectOne(me);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ name: 'Ana López Ruiz' });
      req.flush({ ...user, name: 'Ana López Ruiz' });

      await expect(saving).resolves.toEqual({ saved: true, fieldErrors: {}, error: null });
      expect(facade.profile()?.name).toBe('Ana López Ruiz');
      expect(auth.currentUser()?.name).toBe('Ana López Ruiz');
      expect(facade.saving()).toBe(false);
    });

    it('sends null to clear the phone when it is left empty', async () => {
      await loaded();

      const saving = facade.updateProfile({ name: 'Ana López', phone: '  ' });
      const req = http.expectOne(me);
      expect(req.request.body).toEqual({ phone: null });
      req.flush({ ...user, phone: null });
      await saving;

      expect(facade.profile()?.phone).toBeNull();
    });

    it('sends both fields when both changed', async () => {
      await loaded();

      const saving = facade.updateProfile({ name: 'Ana Ruiz', phone: '+34600111222' });
      const req = http.expectOne(me);
      expect(req.request.body).toEqual({ name: 'Ana Ruiz', phone: '+34600111222' });
      req.flush({ ...user, name: 'Ana Ruiz', phone: '+34600111222' });
      await saving;
    });

    it('sends nothing when nothing changed', async () => {
      await loaded();

      await expect(facade.updateProfile({ name: 'Ana López', phone: '600000000' })).resolves.toEqual({
        saved: true,
        fieldErrors: {},
        error: null,
      });
      http.expectNone(me);
    });

    it('maps the 400 fieldErrors to Spanish messages under each field and keeps the profile', async () => {
      await loaded();

      const saving = facade.updateProfile({ name: 'An', phone: '612' });
      http.expectOne(me).flush(
        {
          status: 400,
          message: 'Validation failed',
          fieldErrors: { name: 'size must be between 2 and 80', phone: 'must be an E.164 or a Spanish 9-digit phone number' },
        },
        { status: 400, statusText: 'Bad Request' },
      );

      await expect(saving).resolves.toEqual({
        saved: false,
        fieldErrors: {
          name: 'El nombre debe tener entre 2 y 80 caracteres.',
          phone: 'Teléfono no válido. Ej.: 600111222 o +34600111222.',
        },
        error: null,
      });
      expect(facade.profile()).toEqual(user);
    });

    it('any other failure gives a general Spanish error', async () => {
      await loaded();

      const saving = facade.updateProfile({ name: 'Ana Ruiz', phone: '600000000' });
      http.expectOne(me).flush(null, { status: 500, statusText: 'Error' });

      await expect(saving).resolves.toEqual({ saved: false, fieldErrors: {}, error: 'No se pudo guardar tu perfil.' });
      expect(facade.saving()).toBe(false);
    });
  });
});
