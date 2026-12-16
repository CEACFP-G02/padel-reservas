import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ActiveClubStore } from '../../core/club/active-club.store';

import { DashboardSummary, OccupancyItem } from '../../shared/models';
import { API, setUpHttp } from '../../testing/http';
import { DashboardFacade } from './dashboard.facade';

describe('DashboardFacade', () => {
  const summary: DashboardSummary = {
    date: '2026-06-08',
    activeCourts: 4,
    bookingsToday: 12,
    upcomingBookings: 37,
    occupancyRate: 41.7,
    revenueToday: 192,
  };
  const url = `${API}/dashboard/summary`;

  let facade: DashboardFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    http = setUpHttp();
    facade = TestBed.inject(DashboardFacade);
  });

  afterEach(() => http.verify());

  /** Makes another club the active one and runs the effects. */
  function switchClub(): void {
    const store = TestBed.inject(ActiveClubStore);
    store.select((store.activeClubId() ?? 0) + 1);
    TestBed.tick();
    localStorage.clear();
  }

  it('starts with empty state', () => {
    expect(facade.summary()).toBeNull();
    expect(facade.loading()).toBe(false);
    expect(facade.error()).toBeNull();
  });

  it("getDashboardSummary loads today's KPIs and flags loading meanwhile", async () => {
    const loading = facade.getDashboardSummary();
    expect(facade.loading()).toBe(true);

    http.expectOne(url).flush(summary);
    await loading;

    expect(facade.summary()).toEqual(summary);
    expect(facade.loading()).toBe(false);
    expect(facade.error()).toBeNull();
  });

  it('clears the summary and sets a Spanish error when loading fails', async () => {
    const first = facade.getDashboardSummary();
    http.expectOne(url).flush(summary);
    await first;

    const failing = facade.getDashboardSummary();
    http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
    await failing;

    expect(facade.summary()).toBeNull();
    expect(facade.error()).toBe('No se pudo cargar el resumen.');
    expect(facade.loading()).toBe(false);
  });

  it('clears a previous error on a successful reload', async () => {
    const failing = facade.getDashboardSummary();
    http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
    await failing;

    const retry = facade.getDashboardSummary();
    expect(facade.error()).toBeNull();
    http.expectOne(url).flush(summary);
    await retry;

    expect(facade.summary()).toEqual(summary);
  });

  describe('occupancy charts', () => {
    const statsUrl = `${API}/stats/occupancy`;
    const day = (period: string, available: number, booked: number): OccupancyItem => ({
      period,
      availableSlots: available,
      bookedSlots: booked,
      occupancy: available ? Math.round((booked / available) * 1000) / 1000 : 0,
    });
    /** November 2026: 30 days of 20 slots; days 1–12 booked 1..12, the rest has future bookings. */
    const november = Array.from({ length: 30 }, (_, i) =>
      day(`2026-11-${String(i + 1).padStart(2, '0')}`, 20, i < 12 ? i + 1 : 3),
    );
    /** Dec 2024 … Nov 2026. */
    const months = Array.from({ length: 24 }, (_, i) => {
      const date = new Date(2024, 11 + i, 1);
      const period = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      return day(period, 100, period === '2025-10' ? 62 : period === '2025-08' ? 18 : 40);
    });

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 10, 12, 10, 0));
    });

    afterEach(() => vi.useRealTimers());

    function requests() {
      const all = http.match((r) => r.url === statsUrl);
      const byGroup = (groupBy: string) =>
        all.find((r) => r.request.params.get('groupBy') === groupBy)!;
      return { all, month: byGroup('day'), history: byGroup('month') };
    }

    async function loaded(courtId: number | null = null) {
      const loading =
        courtId === null ? facade.loadOccupancyCharts() : facade.setCourtFilter(courtId);
      const { month, history } = requests();
      month.flush({ groupBy: 'day', from: '2026-11-01', to: '2026-11-30', items: november });
      history.flush({ groupBy: 'month', from: '2024-12-01', to: '2026-11-30', items: months });
      await loading;
    }

    it('starts without charts or a court filter', () => {
      expect(facade.courtFilter()).toBeNull();
      expect(facade.monthSeries()).toBeNull();
      expect(facade.historySeries()).toBeNull();
      expect(facade.loadingCharts()).toBe(false);
      expect(facade.chartError()).toBeNull();
    });

    it('requests this month by day and the last 24 months by month, in parallel', async () => {
      const loading = facade.loadOccupancyCharts();
      expect(facade.loadingCharts()).toBe(true);

      const { all, month, history } = requests();
      expect(all).toHaveLength(2);
      expect(month.request.params.toString()).toBe('from=2026-11-01&to=2026-11-30&groupBy=day');
      expect(history.request.params.toString()).toBe('from=2024-12-01&to=2026-11-30&groupBy=month');
      month.flush({ groupBy: 'day', from: '2026-11-01', to: '2026-11-30', items: november });
      history.flush({ groupBy: 'month', from: '2024-12-01', to: '2026-11-30', items: months });
      await loading;

      expect(facade.loadingCharts()).toBe(false);
    });

    it('filters both requests by the selected court', async () => {
      const loading = facade.setCourtFilter(3);

      const { month, history } = requests();
      expect(facade.courtFilter()).toBe(3);
      expect(month.request.params.get('courtId')).toBe('3');
      expect(history.request.params.get('courtId')).toBe('3');
      month.flush({ groupBy: 'day', from: '2026-11-01', to: '2026-11-30', items: [] });
      history.flush({ groupBy: 'month', from: '2024-12-01', to: '2026-11-30', items: [] });
      await loading;
    });

    it('maps the month to one percentage per day, with future days as gaps', async () => {
      await loaded();
      const series = facade.monthSeries()!;

      expect(series.labels).toHaveLength(30);
      expect(series.labels.slice(0, 3)).toEqual(['1', '2', '3']);
      expect(series.series).toHaveLength(1);
      const values = series.series[0].values;
      expect(values[0]).toBe(5);
      expect(values[11]).toBe(60);
      expect(values.slice(12)).toEqual(Array(18).fill(null));
    });

    it("averages the month's days so far, weighted by available slots", async () => {
      await loaded();

      // Days 1–12: (1 + … + 12) / (12 × 20) = 78 / 240 = 32.5 % → 33 %.
      expect(facade.monthAverage()).toBe(33);
    });

    it('maps the history to one percentage per month with Spanish labels, and finds the best and worst month', async () => {
      await loaded();
      const series = facade.historySeries()!;

      expect(series.labels[0]).toBe('dic 24');
      expect(series.labels[23]).toBe('nov 26');
      expect(series.series[0].values[10]).toBe(62);
      expect(facade.bestMonth()).toEqual({ label: 'oct 25', occupancy: 62 });
      expect(facade.worstMonth()).toEqual({ label: 'ago 25', occupancy: 18 });
    });

    it('leaves the current, unfinished month and months without availability out of best and worst', async () => {
      const loading = facade.loadOccupancyCharts();
      const { month, history } = requests();
      month.flush({ groupBy: 'day', from: '2026-11-01', to: '2026-11-30', items: november });
      history.flush({
        groupBy: 'month',
        from: '2024-12-01',
        to: '2026-11-30',
        items: [day('2026-09', 100, 30), day('2026-10', 0, 0), day('2026-11', 100, 5)],
      });
      await loading;

      expect(facade.bestMonth()).toEqual({ label: 'sep 26', occupancy: 30 });
      expect(facade.worstMonth()).toEqual({ label: 'sep 26', occupancy: 30 });
    });

    it('sets a Spanish error and clears the charts when a request fails', async () => {
      await loaded();

      const loading = facade.loadOccupancyCharts();
      const { month, history } = requests();
      month.flush(null, { status: 500, statusText: 'Error' });
      await loading;

      // forkJoin gives up on the other request as soon as one fails.
      expect(history.cancelled).toBe(true);
      expect(facade.chartError()).toBe('No se pudieron cargar las estadísticas de ocupación.');
      expect(facade.monthSeries()).toBeNull();
      expect(facade.historySeries()).toBeNull();
      expect(facade.monthAverage()).toBeNull();
      expect(facade.loadingCharts()).toBe(false);
    });

    it('forgets the court filter and the charts of the previous club when the active club changes', async () => {
      await loaded(3);
      expect(facade.monthSeries()).not.toBeNull();

      switchClub();

      expect(facade.courtFilter()).toBeNull();
      expect(facade.monthSeries()).toBeNull();
      expect(facade.historySeries()).toBeNull();
    });
  });
});
