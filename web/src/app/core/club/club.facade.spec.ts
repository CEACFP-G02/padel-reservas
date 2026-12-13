import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { clubFixture } from '../../testing/fixtures';
import { API, setUpHttp } from '../../testing/http';
import { ActiveClubStore } from './active-club.store';
import { ClubError, ClubFacade } from './club.facade';

const barcelona = clubFixture({ id: 1, name: 'Barcelona' });
const valencia = clubFixture({ id: 2, name: 'Valencia' });
const girona = clubFixture({ id: 3, name: 'Girona' });

describe('ClubFacade', () => {
  let facade: ClubFacade;
  let store: ActiveClubStore;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    http = setUpHttp();
    facade = TestBed.inject(ClubFacade);
    store = TestBed.inject(ActiveClubStore);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  async function errorOf(promise: Promise<unknown>): Promise<ClubError> {
    return promise.then(
      () => {
        throw new Error('expected a rejection');
      },
      (error: unknown) => error as ClubError,
    );
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve));

  async function loaded(clubs = [barcelona, valencia]): Promise<void> {
    const loading = facade.loadClubs();
    http.expectOne(`${API}/clubs`).flush(clubs);
    await loading;
  }

  describe('loadClubs', () => {
    it('loads every club into the store, which picks the active one', async () => {
      expect(facade.loaded()).toBe(false);

      await loaded();

      expect(facade.clubs()).toEqual([barcelona, valencia]);
      expect(store.activeClubId()).toBe(1);
      expect(facade.activeClub()).toEqual(barcelona);
      expect(facade.loaded()).toBe(true);
      expect(facade.loading()).toBe(false);
    });

    it('explains a failure and keeps the clubs it had', async () => {
      await loaded();

      const loading = facade.loadClubs();
      http.expectOne(`${API}/clubs`).flush(null, { status: 500, statusText: 'Error' });
      await loading;

      expect(facade.error()).toBe('No se pudieron cargar los clubes.');
      expect(facade.clubs()).toEqual([barcelona, valencia]);
      expect(facade.loaded()).toBe(true);
    });
  });

  it('select makes a club the active one', async () => {
    await loaded();

    facade.select(2);

    expect(store.activeClubId()).toBe(2);
  });

  describe('createClub', () => {
    it('POSTs the club, then reloads the list into the store', async () => {
      await loaded();

      const creating = facade.createClub({ name: 'Girona' });
      const req = http.expectOne({ method: 'POST', url: `${API}/clubs` });
      expect(req.request.body).toEqual({ name: 'Girona' });
      req.flush(girona);
      await settle();
      http.expectOne({ method: 'GET', url: `${API}/clubs` }).flush([barcelona, girona, valencia]);

      await expect(creating).resolves.toEqual(girona);
      expect(facade.clubs()).toEqual([barcelona, girona, valencia]);
      expect(store.activeClubId()).toBe(1);
    });

    it('maps a duplicate name (409) to the name field', async () => {
      const creating = facade.createClub({ name: 'valencia' });
      http
        .expectOne(`${API}/clubs`)
        .flush(
          { status: 409, message: 'Club name valencia is already in use' },
          { status: 409, statusText: 'Conflict' },
        );

      const error = await errorOf(creating);
      expect(error).toBeInstanceOf(ClubError);
      expect(error.fieldErrors).toEqual({ name: 'Ya existe un club con ese nombre.' });
    });

    it('maps a 400 on the name to the name field and any other failure to a message', async () => {
      const invalid = facade.createClub({ name: ' ' });
      http
        .expectOne(`${API}/clubs`)
        .flush(
          { status: 400, message: 'Validation failed', fieldErrors: { name: 'must not be blank' } },
          { status: 400, statusText: 'Bad Request' },
        );
      const error = await errorOf(invalid);
      expect(error.message).toBe('Revisa los datos del club.');
      expect(error.fieldErrors).toEqual({
        name: 'El nombre es obligatorio (máximo 100 caracteres).',
      });

      const failing = facade.createClub({ name: 'Girona' });
      http.expectOne(`${API}/clubs`).flush(null, { status: 500, statusText: 'Error' });
      const failure = await errorOf(failing);
      expect(failure.message).toBe('No se pudo guardar el club.');
      expect(failure.fieldErrors).toEqual({});
    });
  });

  describe('updateClub', () => {
    it('PATCHes the club and reloads the list, so deactivating the active club falls back to another', async () => {
      await loaded();

      const updating = facade.updateClub(1, { active: false });
      const req = http.expectOne({ method: 'PATCH', url: `${API}/clubs/1` });
      expect(req.request.body).toEqual({ active: false });
      req.flush({ ...barcelona, active: false });
      await settle();
      http
        .expectOne({ method: 'GET', url: `${API}/clubs` })
        .flush([{ ...barcelona, active: false }, valencia]);

      await expect(updating).resolves.toEqual({ ...barcelona, active: false });
      expect(store.activeClubId()).toBe(2);
    });

    it('explains that the default club cannot be deactivated (409)', async () => {
      const updating = facade.updateClub(1, { active: false });
      http
        .expectOne(`${API}/clubs/1`)
        .flush(
          { status: 409, message: 'The default club cannot be deactivated' },
          { status: 409, statusText: 'Conflict' },
        );

      const error = await errorOf(updating);
      expect(error.message).toBe('El club principal no se puede desactivar.');
      expect(error.fieldErrors).toEqual({});
    });

    it('maps a name another club uses (409) to the name field', async () => {
      const updating = facade.updateClub(2, { name: 'Barcelona' });
      http
        .expectOne(`${API}/clubs/2`)
        .flush(
          { status: 409, message: 'Club name Barcelona is already in use' },
          { status: 409, statusText: 'Conflict' },
        );

      expect((await errorOf(updating)).fieldErrors).toEqual({
        name: 'Ya existe un club con ese nombre.',
      });
    });

    it('explains a club that no longer exists (404)', async () => {
      const updating = facade.updateClub(9, { name: 'Girona' });
      http
        .expectOne(`${API}/clubs/9`)
        .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });

      expect((await errorOf(updating)).message).toBe('El club ya no existe.');
    });
  });
});
