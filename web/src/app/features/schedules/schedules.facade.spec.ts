import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ActiveClubStore } from '../../core/club/active-club.store';

import { Court, CourtType, Schedule } from '../../shared/models';
import { API, pageOf, setUpHttp } from '../../testing/http';
import { ScheduleError } from '../schedule/schedule.facade';
import { SchedulesFacade } from './schedules.facade';

describe('SchedulesFacade', () => {
  const pc1: Court = { id: 1, name: 'PC-01', type: CourtType.GLASS, indoor: true, active: true };
  const pc2: Court = { id: 2, name: 'PC-02', type: CourtType.WALL, indoor: false, active: true };
  const pc3: Court = { id: 3, name: 'PC-03', type: CourtType.WALL, indoor: true, active: true };
  const schedule: Schedule = {
    slotMinutes: 60,
    price: 14,
    weekdays: [
      { day: 'MONDAY', open: '08:00', close: '14:00' },
      { day: 'WEDNESDAY', open: '08:00', close: '14:00' },
      { day: 'WEDNESDAY', open: '17:00', close: '22:00' },
    ],
  };
  const template: Schedule = {
    slotMinutes: 90,
    price: 20,
    weekdays: [{ day: 'SATURDAY', open: '09:00', close: '21:00' }],
  };
  const scheduleUrl = (id: number) => `${API}/courts/${id}/schedule`;

  let facade: SchedulesFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    http = setUpHttp();
    facade = TestBed.inject(SchedulesFacade);
  });

  afterEach(() => http.verify());

  /** Makes another club the active one and runs the effects. */
  function switchClub(): void {
    const store = TestBed.inject(ActiveClubStore);
    store.select((store.activeClubId() ?? 0) + 1);
    TestBed.tick();
    localStorage.clear();
  }

  async function errorOf(promise: Promise<unknown>): Promise<ScheduleError> {
    try {
      await promise;
    } catch (error) {
      return error as ScheduleError;
    }
    throw new Error('expected the promise to reject');
  }

  /** Loads PC-01 with a schedule and PC-02 without one. */
  async function loaded(courts: Court[] = [pc1, pc2]): Promise<void> {
    const loading = facade.loadMatrix();
    http.expectOne((r) => r.url === `${API}/courts`).flush(pageOf(courts));
    await Promise.resolve();
    for (const court of courts) {
      const req = http.expectOne(scheduleUrl(court.id));
      if (court.id === pc2.id) {
        req.flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      } else {
        req.flush(schedule);
      }
    }
    await loading;
  }

  it('starts empty, without a template', () => {
    expect(facade.courts()).toEqual([]);
    expect(facade.weekMatrix()).toEqual([]);
    expect(facade.template()).toBeNull();
    expect(facade.canApplyTemplate()).toBe(false);
    expect(facade.loading()).toBe(false);
    expect(facade.error()).toBeNull();
  });

  describe('loadMatrix', () => {
    it('loads the active courts and each schedule into a week matrix', async () => {
      const loading = facade.loadMatrix();
      expect(facade.loading()).toBe(true);
      http
        .expectOne((r) => r.url === `${API}/courts` && r.params.get('active') === 'true')
        .flush(pageOf([pc1, pc2]));
      await Promise.resolve();
      http.expectOne(scheduleUrl(1)).flush(schedule);
      http
        .expectOne(scheduleUrl(2))
        .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      await loading;

      expect(facade.loading()).toBe(false);
      expect(facade.courts()).toEqual([pc1, pc2]);
      expect(facade.schedulesByCourtId()).toEqual({ 1: schedule, 2: null });
      const [first, second] = facade.weekMatrix();
      expect(first.court).toEqual(pc1);
      expect(first.missing).toBe(false);
      expect(first.schedule).toEqual(schedule);
      expect(first.days.map((d) => d.day)).toEqual([
        'MONDAY',
        'TUESDAY',
        'WEDNESDAY',
        'THURSDAY',
        'FRIDAY',
        'SATURDAY',
        'SUNDAY',
      ]);
      expect(first.days[2].ranges).toEqual([
        { open: '08:00', close: '14:00' },
        { open: '17:00', close: '22:00' },
      ]);
      expect(first.days[1].ranges).toEqual([]);
      expect(second.missing).toBe(true);
      expect(second.schedule).toBeNull();
      expect(second.days.every((d) => d.ranges.length === 0)).toBe(true);
    });

    it('sets a Spanish error when the courts cannot be loaded', async () => {
      const loading = facade.loadMatrix();
      http
        .expectOne((r) => r.url === `${API}/courts`)
        .flush(null, { status: 500, statusText: 'Error' });
      await loading;

      expect(facade.weekMatrix()).toEqual([]);
      expect(facade.error()).toBe('No se pudieron cargar los horarios.');
      expect(facade.loading()).toBe(false);
    });

    it('sets the error when a schedule fails with anything but 404', async () => {
      const loading = facade.loadMatrix();
      http.expectOne((r) => r.url === `${API}/courts`).flush(pageOf([pc1]));
      await Promise.resolve();
      http.expectOne(scheduleUrl(1)).flush(null, { status: 500, statusText: 'Error' });
      await loading;

      expect(facade.error()).toBe('No se pudieron cargar los horarios.');
    });

    it('has an empty matrix when there are no courts', async () => {
      const loading = facade.loadMatrix();
      http.expectOne((r) => r.url === `${API}/courts`).flush(pageOf([]));
      await loading;

      expect(facade.weekMatrix()).toEqual([]);
      expect(facade.error()).toBeNull();
    });
  });

  describe('updateDay', () => {
    it('PUTs the full schedule with only that weekday replaced and stores the saved one', async () => {
      await loaded();
      const saved: Schedule = {
        ...schedule,
        weekdays: [
          { day: 'MONDAY', open: '08:00', close: '14:00' },
          { day: 'WEDNESDAY', open: '09:00', close: '13:00' },
        ],
      };

      const updating = facade.updateDay(1, 'WEDNESDAY', [{ open: '09:00', close: '13:00' }]);
      const req = http.expectOne(scheduleUrl(1));
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(saved);
      req.flush(saved);

      expect(await updating).toEqual(saved);
      expect(facade.weekMatrix()[0].days[2].ranges).toEqual([{ open: '09:00', close: '13:00' }]);
    });

    it('rejects a court without a schedule without calling the API', async () => {
      await loaded();

      expect((await errorOf(facade.updateDay(2, 'MONDAY', []))).message).toBe(
        'La pista aún no tiene horario: créalo primero con la semana completa.',
      );
    });

    it('surfaces a 400 rule violation with the API message', async () => {
      await loaded();

      const updating = facade.updateDay(1, 'MONDAY', [{ open: '08:00', close: '08:30' }]);
      http
        .expectOne(scheduleUrl(1))
        .flush(
          { status: 400, message: 'MONDAY 08:00-08:30: shorter than one slot' },
          { status: 400, statusText: 'Bad Request' },
        );

      expect((await errorOf(updating)).message).toBe(
        'El servidor rechazó el horario: MONDAY 08:00-08:30: shorter than one slot',
      );
      expect(facade.schedulesByCourtId()[1]).toEqual(schedule);
    });
  });

  describe('copyDayToWeek', () => {
    it("PUTs every weekday set to that day's ranges", async () => {
      await loaded();

      const copying = facade.copyDayToWeek(1, 'MONDAY');
      const req = http.expectOne(scheduleUrl(1));
      const body = req.request.body as Schedule;
      expect(body.slotMinutes).toBe(60);
      expect(body.weekdays).toHaveLength(7);
      expect(body.weekdays.every((r) => r.open === '08:00' && r.close === '14:00')).toBe(true);
      req.flush(body);
      await copying;

      expect(facade.weekMatrix()[0].days.every((d) => d.ranges.length === 1)).toBe(true);
    });
  });

  describe('saveWeek', () => {
    it('PUTs the given week, creating the schedule of a court that had none', async () => {
      await loaded();

      const saving = facade.saveWeek(2, template);
      const req = http.expectOne(scheduleUrl(2));
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(template);
      req.flush(template);

      expect(await saving).toEqual(template);
      expect(facade.weekMatrix()[1].missing).toBe(false);
    });

    it('maps 400 field errors to Spanish messages on slotMinutes and price', async () => {
      const saving = facade.saveWeek(1, template);
      http.expectOne(scheduleUrl(1)).flush(
        {
          status: 400,
          message: 'Validation failed',
          fieldErrors: { slotMinutes: 'x', price: 'y' },
        },
        { status: 400, statusText: 'Bad Request' },
      );

      const error = await errorOf(saving);
      expect(error).toBeInstanceOf(ScheduleError);
      expect(error.message).toBe('Revisa los datos del horario.');
      expect(error.fieldErrors).toEqual({
        slotMinutes: 'La duración del turno debe estar entre 30 y 240 minutos.',
        price: 'El precio debe ser mayor o igual que 0, con 2 decimales como máximo.',
      });
    });

    it('rejects a 404 and any other failure with Spanish messages', async () => {
      const missing = facade.saveWeek(1, template);
      http
        .expectOne(scheduleUrl(1))
        .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      expect((await errorOf(missing)).message).toBe('La pista ya no existe.');

      const failing = facade.saveWeek(1, template);
      http.expectOne(scheduleUrl(1)).flush(null, { status: 500, statusText: 'Error' });
      expect((await errorOf(failing)).message).toBe('No se pudo guardar el horario.');
    });
  });

  describe('template', () => {
    it('is kept in the session and enables applying it', () => {
      facade.setTemplate(template);

      expect(facade.template()).toEqual(template);
      expect(facade.canApplyTemplate()).toBe(true);
    });
  });

  describe('applyTemplateToAll', () => {
    it('PUTs the template once per court in parallel and reports every court applied', async () => {
      await loaded();
      facade.setTemplate(template);

      const applying = facade.applyTemplateToAll();
      const requests = [http.expectOne(scheduleUrl(1)), http.expectOne(scheduleUrl(2))];
      expect(requests.map((r) => r.request.method)).toEqual(['PUT', 'PUT']);
      expect(requests.map((r) => r.request.body)).toEqual([template, template]);
      requests.forEach((r) => r.flush(template));

      expect(await applying).toEqual({ applied: [pc1, pc2], failed: [] });
      expect(facade.schedulesByCourtId()).toEqual({ 1: template, 2: template });
    });

    it('reports the courts that failed and keeps the others applied', async () => {
      await loaded([pc1, pc2, pc3]);
      facade.setTemplate(template);

      const applying = facade.applyTemplateToAll();
      http.expectOne(scheduleUrl(1)).flush(template);
      http.expectOne(scheduleUrl(2)).flush(null, { status: 500, statusText: 'Error' });
      http.expectOne(scheduleUrl(3)).flush(template);

      expect(await applying).toEqual({ applied: [pc1, pc3], failed: [pc2] });
      expect(facade.schedulesByCourtId()).toEqual({ 1: template, 2: null, 3: template });
    });

    it('rejects without a template and sends nothing', async () => {
      await loaded();

      await expect(facade.applyTemplateToAll()).rejects.toThrow(
        'Crea primero una plantilla semanal',
      );
    });
  });

  describe('applyCourtToAll', () => {
    const pc4: Court = { id: 4, name: 'PE-04', type: CourtType.GLASS, indoor: false, active: true };
    const courtsUrl = (r: { url: string }) => r.url === `${API}/courts`;

    /** PC-01 (with schedule), PC-02 (none), PC-03 and PE-04 (with schedule). */
    async function loadedFour(): Promise<void> {
      const loading = facade.loadMatrix();
      http.expectOne(courtsUrl).flush(pageOf([pc1, pc2, pc3, pc4]));
      await Promise.resolve();
      http.expectOne(scheduleUrl(1)).flush(schedule);
      http
        .expectOne(scheduleUrl(2))
        .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      http.expectOne(scheduleUrl(3)).flush(template);
      http.expectOne(scheduleUrl(4)).flush(template);
      await loading;
    }

    /** Answers the reload that follows the copy. */
    async function reload(): Promise<void> {
      await new Promise((resolve) => setTimeout(resolve));
      http.expectOne(courtsUrl).flush(pageOf([pc1, pc2, pc3, pc4]));
      await Promise.resolve();
      [1, 2, 3, 4].forEach((id) => http.expectOne(scheduleUrl(id)).flush(schedule));
    }

    it("PUTs the source's week, price and slot length once to every other court, and nothing else", async () => {
      await loadedFour();

      const applying = facade.applyCourtToAll(1);
      const puts = http.match((r) => r.method === 'PUT');
      expect(puts.map((r) => r.request.url)).toEqual([
        scheduleUrl(2),
        scheduleUrl(3),
        scheduleUrl(4),
      ]);
      expect(puts.every((r) => JSON.stringify(r.request.body) === JSON.stringify(schedule))).toBe(
        true,
      );
      http.expectNone((r) => r.method === 'PATCH' || r.method === 'PUT');
      puts.forEach((r) => r.flush(schedule));
      await reload();

      expect(await applying).toEqual({ applied: [pc2, pc3, pc4], failed: [] });
    });

    it('names the courts that failed and keeps the others applied', async () => {
      await loadedFour();

      const applying = facade.applyCourtToAll(1);
      http.expectOne(scheduleUrl(2)).flush(schedule);
      http.expectOne(scheduleUrl(3)).flush(null, { status: 500, statusText: 'Error' });
      http
        .expectOne(scheduleUrl(4))
        .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      await reload();

      expect(await applying).toEqual({ applied: [pc2], failed: [pc3, pc4] });
    });

    it('reloads the matrix once every court has answered', async () => {
      await loadedFour();

      const applying = facade.applyCourtToAll(1);
      http.match((r) => r.method === 'PUT').forEach((r) => r.flush(schedule));
      await reload();
      await applying;

      expect(facade.weekMatrix().every((row) => !row.missing)).toBe(true);
    });

    it('rejects a source court without schedule and writes nothing', async () => {
      await loadedFour();

      await expect(facade.applyCourtToAll(2)).rejects.toThrow('Esta pista no tiene horario');
      http.expectNone((r) => r.method === 'PUT');
    });
  });

  it('forgets the weekly template of the previous club when the active club changes', () => {
    facade.setTemplate(template);

    switchClub();

    expect(facade.template()).toBeNull();
    expect(facade.canApplyTemplate()).toBe(false);
  });
});
