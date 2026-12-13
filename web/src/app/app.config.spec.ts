import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { appConfig } from './app.config';
import { writeTokens } from './core/auth/token-storage';
import { ActiveClubStore } from './core/club/active-club.store';
import { API } from './testing/http';

describe('appConfig', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('sends the token and the active club on every API request, also when retried after a refresh', async () => {
    writeTokens({ accessToken: 'old', refreshToken: 'r' });
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    const backend = TestBed.inject(HttpTestingController);
    TestBed.inject(ActiveClubStore).select(2);

    TestBed.inject(HttpClient).get(`${API}/courts`).subscribe();
    backend.match(`${API}/auth/me`);
    backend.expectOne(`${API}/courts`).flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne(`${API}/auth/refresh`).flush({ accessToken: 'new' });
    await new Promise((resolve) => setTimeout(resolve));

    const retry = backend.expectOne(`${API}/courts`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
    expect(retry.request.headers.get('X-Club-Id')).toBe('2');
  });
});
