import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { courtFixture, pageOf, scheduleFixture } from '../../testing/fixtures';
import { ActiveClubStore } from '../../core/club/active-club.store';
import { CourtFacade } from './court.facade';

describe('CourtFacade', () => {
  const base = `${environment.apiBaseUrl}/courts`;
  const central = courtFixture({ id: 1, name: 'PC-01' });
  const side = courtFixture({ id: 2, name: 'PE-02', indoor: false });
  /** Lets an awaited response resolve so the follow-up requests are sent. */
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  let facade: CourtFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    facade = TestBed.inject(CourtFacade);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts empty', () => {
    expect(facade.courts()).toEqual([]);
    expect(facade.selected()).toBeNull();
    expect(facade.loading()).toBe(false);
    expect(facade.error()).toBeNull();
  });

  describe('listCourts', () => {
    it('loads the active courts, then each schedule in parallel for the price chip', async () => {
      const loading = facade.listCourts();
      expect(facade.loading()).toBe(true);
      const req = http.expectOne((r) => r.url === base);
      expect(req.request.params.get('active')).toBe('true');
      expect(req.request.params.get('size')).toBe('100');
      req.flush(pageOf([central, side]));
      await settle();

      expect(facade.courts()).toEqual([central, side]);
      expect(facade.loading()).toBe(false);
      http.expectOne(`${base}/1/schedule`).flush(scheduleFixture());
      http.expectOne(`${base}/2/schedule`).flush(null, { status: 404, statusText: 'Not Found' });
      await loading;

      expect(facade.schedules()).toEqual({ 1: scheduleFixture() });
      expect(facade.error()).toBeNull();
    });

    it('an empty list is empty, with no error', async () => {
      const loading = facade.listCourts();
      http.expectOne((r) => r.url === base).flush(pageOf([]));
      await loading;

      expect(facade.courts()).toEqual([]);
      expect(facade.error()).toBeNull();
      expect(facade.loading()).toBe(false);
    });

    it('a failure sets a Spanish error and never rejects', async () => {
      const loading = facade.listCourts();
      http.expectOne((r) => r.url === base).flush(null, { status: 500, statusText: 'Error' });
      await expect(loading).resolves.toBeUndefined();

      expect(facade.error()).toBe('No se pudieron cargar las pistas.');
      expect(facade.loading()).toBe(false);
    });

    it('refresh reloads the list, clearing the previous error', async () => {
      const failing = facade.listCourts();
      http.expectOne((r) => r.url === base).flush(null, { status: 500, statusText: 'Error' });
      await failing;

      const refreshing = facade.refresh();
      expect(facade.error()).toBeNull();
      http.expectOne((r) => r.url === base).flush(pageOf([central]));
      await settle();
      http.expectOne(`${base}/1/schedule`).flush(scheduleFixture());
      await refreshing;

      expect(facade.courts()).toEqual([central]);
    });
  });

  describe('getCourt', () => {
    it('selects the court and its schedule', async () => {
      const loading = facade.getCourt(1);
      expect(facade.loading()).toBe(true);
      http.expectOne(`${base}/1`).flush(central);
      http.expectOne(`${base}/1/schedule`).flush(scheduleFixture());
      await loading;

      expect(facade.selected()).toEqual(central);
      expect(facade.selectedSchedule()).toEqual(scheduleFixture());
      expect(facade.notFound()).toBe(false);
      expect(facade.loading()).toBe(false);
    });

    it('keeps the court when it has no schedule yet', async () => {
      const loading = facade.getCourt(1);
      http.expectOne(`${base}/1`).flush(central);
      http.expectOne(`${base}/1/schedule`).flush(null, { status: 404, statusText: 'Not Found' });
      await loading;

      expect(facade.selected()).toEqual(central);
      expect(facade.selectedSchedule()).toBeNull();
      expect(facade.notFound()).toBe(false);
    });

    it('a missing or inactive court (404) is not found', async () => {
      const loading = facade.getCourt(9);
      http.expectOne(`${base}/9`).flush(null, { status: 404, statusText: 'Not Found' });
      http.expectOne(`${base}/9/schedule`).flush(null, { status: 404, statusText: 'Not Found' });
      await loading;

      expect(facade.selected()).toBeNull();
      expect(facade.notFound()).toBe(true);
      expect(facade.error()).toBe('Pista no encontrada.');
    });

    it('any other failure sets a generic error', async () => {
      const loading = facade.getCourt(1);
      http.expectOne(`${base}/1`).flush(null, { status: 500, statusText: 'Error' });
      http.expectOne(`${base}/1/schedule`).flush(scheduleFixture());
      await loading;

      expect(facade.notFound()).toBe(false);
      expect(facade.error()).toBe('No se pudo cargar la pista.');
    });

    it('drops the previous court when another one is requested', async () => {
      const first = facade.getCourt(1);
      http.expectOne(`${base}/1`).flush(central);
      http.expectOne(`${base}/1/schedule`).flush(scheduleFixture());
      await first;

      const second = facade.getCourt(2);
      expect(facade.selected()).toBeNull();
      expect(facade.selectedSchedule()).toBeNull();
      http.expectOne(`${base}/2`).flush(side);
      http.expectOne(`${base}/2/schedule`).flush(scheduleFixture());
      await second;
      expect(facade.selected()).toEqual(side);
    });
  });

  it('forgets the courts of the previous club when the active club changes', async () => {
    const loading = facade.listCourts();
    http.expectOne((r) => r.url === base).flush(pageOf([central]));
    await settle();
    http.expectOne(`${base}/1/schedule`).flush(scheduleFixture());
    await loading;
    const detail = facade.getCourt(1);
    http.expectOne(`${base}/1`).flush(central);
    http.expectOne(`${base}/1/schedule`).flush(scheduleFixture());
    await detail;

    const store = TestBed.inject(ActiveClubStore);
    store.select((store.activeClubId() ?? 0) + 1);
    TestBed.tick();
    localStorage.clear();

    expect(facade.courts()).toEqual([]);
    expect(facade.schedules()).toEqual({});
    expect(facade.selected()).toBeNull();
    expect(facade.selectedSchedule()).toBeNull();
    expect(facade.error()).toBeNull();
  });
});
