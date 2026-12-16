import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { clubFixture } from '../../testing/fixtures';
import { AuthFacade } from '../auth/auth.facade';
import { ActiveClubStore } from './active-club.store';
import { ClubFacade } from './club.facade';

describe('ClubFacade', () => {
  const api = environment.apiBaseUrl;
  const barcelona = clubFixture({ id: 1, name: 'Barcelona' });
  const valencia = clubFixture({ id: 2, name: 'Valencia' });
  const girona = clubFixture({ id: 3, name: 'Girona' });
  let facade: ClubFacade;
  let store: ActiveClubStore;
  let http: HttpTestingController;
  let loadCurrentUser: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    loadCurrentUser = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthFacade, useValue: { loadCurrentUser } }],
    });
    facade = TestBed.inject(ClubFacade);
    store = TestBed.inject(ActiveClubStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('listPublicClubs', () => {
    it('loads the clubs open for sign-up', async () => {
      const done = facade.listPublicClubs();
      expect(facade.loading()).toBe(true);
      http.expectOne(`${api}/clubs/public`).flush([barcelona, valencia]);
      await done;

      expect(facade.publicClubs()).toEqual([barcelona, valencia]);
      expect(facade.loading()).toBe(false);
      expect(facade.error()).toBeNull();
    });

    it('explains a failure', async () => {
      const done = facade.listPublicClubs();
      http.expectOne(`${api}/clubs/public`).flush({}, { status: 500, statusText: 'Error' });
      await done;

      expect(facade.publicClubs()).toEqual([]);
      expect(facade.error()).toBe('No se pudieron cargar los clubes.');
    });

    it('joinable leaves out the clubs they already belong to', async () => {
      store.setClubs([barcelona]);
      const done = facade.listPublicClubs();
      http.expectOne(`${api}/clubs/public`).flush([barcelona, valencia, girona]);
      await done;

      expect(facade.joinable()).toEqual([valencia, girona]);
    });
  });

  describe('joinClub', () => {
    it('joins and publishes their new club list, keeping the active club', async () => {
      store.setClubs([barcelona]);

      const done = facade.joinClub(2);
      http.expectOne(`${api}/me/clubs/2`).flush([barcelona, valencia], { status: 201, statusText: 'Created' });

      await expect(done).resolves.toBe(true);
      expect(store.clubs()).toEqual([barcelona, valencia]);
      expect(store.activeClubId()).toBe(1);
    });

    it('makes the first club of a client without clubs active', async () => {
      const done = facade.joinClub(2);
      http.expectOne(`${api}/me/clubs/2`).flush([valencia]);
      await done;

      expect(store.activeClubId()).toBe(2);
    });

    it('explains a club that closed meanwhile (404)', async () => {
      const done = facade.joinClub(9);
      http.expectOne(`${api}/me/clubs/9`).flush({}, { status: 404, statusText: 'Not Found' });

      await expect(done).resolves.toBe(false);
      expect(facade.error()).toBe('Ese club ya no está disponible.');
    });

    it('explains any other failure', async () => {
      const done = facade.joinClub(2);
      http.expectOne(`${api}/me/clubs/2`).error(new ProgressEvent('error'), { status: 0 });

      await expect(done).resolves.toBe(false);
      expect(facade.error()).toBe('No se pudo unir al club. Inténtalo de nuevo.');
    });
  });

  describe('loadMyClubs', () => {
    it('reloads the current user, which publishes their clubs', async () => {
      const done = facade.loadMyClubs();
      expect(facade.loading()).toBe(true);
      await done;

      expect(loadCurrentUser).toHaveBeenCalled();
      expect(facade.loading()).toBe(false);
    });

    it('explains a failure', async () => {
      loadCurrentUser.mockRejectedValue(new Error('offline'));
      await facade.loadMyClubs();

      expect(facade.error()).toBe('No se pudieron cargar tus clubes.');
    });
  });

  it('select makes a club active', () => {
    store.setClubs([barcelona, valencia]);
    facade.select(2);
    expect(store.activeClubId()).toBe(2);
  });
});
