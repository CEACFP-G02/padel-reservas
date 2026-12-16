import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { API } from '../../testing/http';
import { AuthFacade } from '../auth/auth.facade';
import { jwtInterceptor } from '../auth/jwt.interceptor';
import { ActiveClubStore } from './active-club.store';
import { clubInterceptor } from './club.interceptor';

describe('clubInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let activeClubId: WritableSignal<number | null>;
  let accessToken: WritableSignal<string | null>;

  function setUp(clubId: number | null, token: string | null = null) {
    activeClubId = signal(clubId);
    accessToken = signal(token);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([jwtInterceptor, clubInterceptor])),
        provideHttpClientTesting(),
        { provide: ActiveClubStore, useValue: { activeClubId } },
        {
          provide: AuthFacade,
          useValue: { accessToken, refreshToken: vi.fn(async () => accessToken.set('new-token')) },
        },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  }

  afterEach(() => backend.verify());

  it('sends the active club to our API, with or without a session', () => {
    setUp(2);

    http.get(`${API}/courts`).subscribe();

    expect(backend.expectOne(`${API}/courts`).request.headers.get('X-Club-Id')).toBe('2');
  });

  it('follows the club selected after the app started', () => {
    setUp(1, 'token');
    activeClubId.set(3);

    http.get(`${API}/courts`).subscribe();

    const req = backend.expectOne(`${API}/courts`);
    expect(req.request.headers.get('X-Club-Id')).toBe('3');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token');
  });

  it('sends no club header while no club is active', () => {
    setUp(null);

    http.get(`${API}/courts`).subscribe();

    expect(backend.expectOne(`${API}/courts`).request.headers.has('X-Club-Id')).toBe(false);
  });

  it('never sends the club to other origins', () => {
    setUp(2);

    http.get('https://example.org/data').subscribe();

    expect(backend.expectOne('https://example.org/data').request.headers.has('X-Club-Id')).toBe(
      false,
    );
  });

  it('keeps the club on the request retried after a refreshed token', async () => {
    setUp(2, 'old-token');

    const result = firstValueFrom(http.get(`${API}/courts`));
    backend.expectOne(`${API}/courts`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await new Promise((resolve) => setTimeout(resolve));
    const retry = backend.expectOne(`${API}/courts`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
    expect(retry.request.headers.get('X-Club-Id')).toBe('2');
    retry.flush([]);

    await expect(result).resolves.toEqual([]);
  });
});
