import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { appConfig } from '../../app.config';
import { CurrentUser, Role } from '../../shared/models';
import { clubFixture } from '../../testing/fixtures';
import { ActiveClubStore } from '../club/active-club.store';
import { environment } from '../../../environments/environment';
import { AuthFacade } from './auth.facade';
import { provideCurrentUserOnStartup } from './current-user-on-startup';
import { writeTokens } from './token-storage';

const API = environment.apiBaseUrl;

const client: CurrentUser = {
  id: 1,
  name: 'Ana López',
  email: 'ana@padel.test',
  phone: null,
  role: Role.CLIENT,
  clubs: [clubFixture({ id: 1 }), clubFixture({ id: 2, name: 'Valencia' })],
};

describe('provideCurrentUserOnStartup', () => {
  let http: HttpTestingController;

  let navigate: ReturnType<typeof vi.spyOn>;

  async function start(url = '/tabs/availability'): Promise<AuthFacade> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideCurrentUserOnStartup(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue(url);
    navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    await TestBed.inject(ApplicationInitStatus).donePromise;
    return TestBed.inject(AuthFacade);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('loads the current user at startup when a token is stored (e.g. after the app is reopened)', async () => {
    writeTokens({ accessToken: 'stored-access', refreshToken: 'stored-refresh' });
    const auth = await start();

    http.expectOne(`${API}/auth/me`).flush(client);
    await Promise.resolve();

    expect(auth.currentUser()).toEqual(client);
  });

  it('keeps the stored active club when it is still one of theirs', async () => {
    writeTokens({ accessToken: 'stored-access', refreshToken: 'stored-refresh' });
    localStorage.setItem('padel.activeClubId', '2');
    await start();

    http.expectOne(`${API}/auth/me`).flush(client);
    await new Promise((resolve) => setTimeout(resolve));

    expect(TestBed.inject(ActiveClubStore).activeClubId()).toBe(2);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('sends the client to choose a club when the stored one is gone and there are several', async () => {
    writeTokens({ accessToken: 'stored-access', refreshToken: 'stored-refresh' });
    localStorage.setItem('padel.activeClubId', '9');
    await start('/tabs/wallet');

    http.expectOne(`${API}/auth/me`).flush(client);

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/choose-club'));
    expect(TestBed.inject(ActiveClubStore).activeClubId()).toBeNull();
  });

  it('does not navigate away from the screens outside the tabs', async () => {
    writeTokens({ accessToken: 'stored-access', refreshToken: 'stored-refresh' });
    await start('/choose-club');

    http.expectOne(`${API}/auth/me`).flush(client);
    await new Promise((resolve) => setTimeout(resolve));

    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not block startup on the profile request', async () => {
    writeTokens({ accessToken: 'stored-access', refreshToken: 'stored-refresh' });
    const auth = await start();

    // Initialisation finished while /auth/me is still pending.
    const req = http.expectOne(`${API}/auth/me`);
    expect(auth.currentUser()).toBeNull();
    req.flush(client);
  });

  it('does nothing when there is no stored session', async () => {
    const auth = await start();

    http.expectNone(`${API}/auth/me`);
    expect(auth.currentUser()).toBeNull();
  });

  it('handles a failed profile request (the interceptor and guard handle the session)', async () => {
    writeTokens({ accessToken: 'stored-access', refreshToken: 'stored-refresh' });
    const failure = Promise.reject(new Error('profile unavailable'));
    const handled = vi.spyOn(failure, 'catch');
    vi.spyOn(AuthFacade.prototype, 'loadCurrentUser').mockReturnValue(failure);

    const auth = await start();

    expect(auth.loadCurrentUser).toHaveBeenCalledTimes(1);
    expect(handled).toHaveBeenCalledTimes(1);
    await expect(handled.mock.results[0].value).resolves.toBeUndefined();
    vi.restoreAllMocks();
  });

  it('is registered in the app config', async () => {
    writeTokens({ accessToken: 'stored-access', refreshToken: 'stored-refresh' });
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    await TestBed.inject(ApplicationInitStatus).donePromise;

    http.expectOne(`${API}/auth/me`).flush(client);
    await Promise.resolve();

    expect(TestBed.inject(AuthFacade).currentUser()).toEqual(client);
  });
});
