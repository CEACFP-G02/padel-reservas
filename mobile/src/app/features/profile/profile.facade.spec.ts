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
});
