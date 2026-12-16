import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthFacade } from '../auth/auth.facade';
import { jwtInterceptor } from '../auth/jwt.interceptor';
import { ActiveClubStore } from './active-club.store';
import { clubInterceptor } from './club.interceptor';

describe('clubInterceptor', () => {
  const api = environment.apiBaseUrl;
  let http: HttpClient;
  let controller: HttpTestingController;

  function setup(activeClubId: number | null, accessToken: string | null = null): void {
    const token = signal(accessToken);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([jwtInterceptor, clubInterceptor])),
        provideHttpClientTesting(),
        { provide: ActiveClubStore, useValue: { activeClubId: signal(activeClubId) } },
        { provide: AuthFacade, useValue: { accessToken: token, refreshToken: vi.fn(async () => token.set('new')) } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  }

  afterEach(() => controller.verify());

  it('sends the active club to our API', () => {
    setup(2);
    http.get(`${api}/courts`).subscribe();
    expect(controller.expectOne(`${api}/courts`).request.headers.get('X-Club-Id')).toBe('2');
  });

  it('sends it without a token too', () => {
    setup(2, null);
    http.get(`${api}/clubs/public`).subscribe();
    expect(controller.expectOne(`${api}/clubs/public`).request.headers.get('X-Club-Id')).toBe('2');
  });

  it('sends nothing without an active club', () => {
    setup(null);
    http.get(`${api}/courts`).subscribe();
    expect(controller.expectOne(`${api}/courts`).request.headers.has('X-Club-Id')).toBe(false);
  });

  it('never sends it to other hosts', () => {
    setup(2);
    http.get('https://example.com/data').subscribe();
    expect(controller.expectOne('https://example.com/data').request.headers.has('X-Club-Id')).toBe(false);
  });

  it('keeps it on the request retried after a 401', async () => {
    setup(2, 'expired');
    const response = firstValueFrom(http.get(`${api}/me/bookings`));

    controller.expectOne(`${api}/me/bookings`).flush({}, { status: 401, statusText: 'Unauthorized' });
    await new Promise((resolve) => setTimeout(resolve));
    const retry = controller.expectOne(`${api}/me/bookings`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
    expect(retry.request.headers.get('X-Club-Id')).toBe('2');
    retry.flush([]);
    await response;
  });
});
