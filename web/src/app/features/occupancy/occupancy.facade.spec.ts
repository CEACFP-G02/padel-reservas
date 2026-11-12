import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { DayOccupancy } from '../../shared/models';
import { API, setUpHttp } from '../../testing/http';
import { OccupancyFacade } from './occupancy.facade';

describe('OccupancyFacade', () => {
  const day = (date: string, totalAvailable = 40, totalBooked = 15): DayOccupancy => ({
    date,
    totalAvailable,
    totalBooked,
    slots: [],
  });
  const dayUrl = `${API}/stats/occupancy/day`;

  let facade: OccupancyFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 12, 10, 0));
    http = setUpHttp();
    facade = TestBed.inject(OccupancyFacade);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  async function answer(date: string, body: DayOccupancy = day(date)) {
    const req = http.expectOne((r) => r.url === dayUrl);
    expect(req.request.params.get('date')).toBe(date);
    req.flush(body);
    await Promise.resolve();
  }

  it('starts on today with nothing loaded', () => {
    expect(facade.date()).toBe('2026-11-12');
    expect(facade.day()).toBeNull();
    expect(facade.kpis()).toBeNull();
    expect(facade.loading()).toBe(false);
    expect(facade.error()).toBeNull();
  });

  it('loads a date', async () => {
    const loading = facade.load('2026-11-20');
    expect(facade.date()).toBe('2026-11-20');
    expect(facade.loading()).toBe(true);
    await answer('2026-11-20');
    await loading;

    expect(facade.day()).toEqual(day('2026-11-20'));
    expect(facade.loading()).toBe(false);
  });

  it('moves to the next and previous day, across months', async () => {
    let moving = facade.load('2026-11-30');
    await answer('2026-11-30');
    await moving;

    moving = facade.nextDay();
    await answer('2026-12-01');
    await moving;
    expect(facade.date()).toBe('2026-12-01');

    moving = facade.prevDay();
    await answer('2026-11-30');
    await moving;
    moving = facade.prevDay();
    await answer('2026-11-29');
    await moving;
    expect(facade.date()).toBe('2026-11-29');
  });

  it('goes back to today', async () => {
    let loading = facade.load('2026-01-05');
    await answer('2026-01-05');
    await loading;

    loading = facade.today();
    await answer('2026-11-12');
    await loading;

    expect(facade.date()).toBe('2026-11-12');
  });

  it('computes the KPIs: booked, free and the rounded occupancy percentage', async () => {
    const loading = facade.load('2026-11-12');
    await answer('2026-11-12', day('2026-11-12', 60, 23));
    await loading;

    expect(facade.kpis()).toEqual({ booked: 23, free: 37, occupancy: 38 });
  });

  it('has a 0 % occupancy when nothing is available', async () => {
    const loading = facade.load('2026-11-12');
    await answer('2026-11-12', day('2026-11-12', 0, 0));
    await loading;

    expect(facade.kpis()).toEqual({ booked: 0, free: 0, occupancy: 0 });
  });

  it('clears the day and sets a Spanish error on failure', async () => {
    let loading = facade.load('2026-11-12');
    await answer('2026-11-12');
    await loading;

    loading = facade.load('2026-11-13');
    http.expectOne((r) => r.url === dayUrl).flush(null, { status: 500, statusText: 'Error' });
    await loading;

    expect(facade.day()).toBeNull();
    expect(facade.kpis()).toBeNull();
    expect(facade.error()).toBe('No se pudo cargar la ocupación.');
    expect(facade.date()).toBe('2026-11-13');
  });

  it('ignores a slow answer for a date that is no longer selected', async () => {
    const first = facade.load('2026-11-12');
    const second = facade.load('2026-11-13');
    const [slow, fast] = http.match((r) => r.url === dayUrl);
    fast.flush(day('2026-11-13'));
    await second;
    slow.flush(day('2026-11-12'));
    await first;

    expect(facade.day()?.date).toBe('2026-11-13');
  });
});
