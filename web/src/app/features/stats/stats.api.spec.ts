import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API, setUpHttp } from '../../testing/http';
import { StatsApi } from './stats.api';

describe('StatsApi', () => {
  let api: StatsApi;
  let http: HttpTestingController;

  beforeEach(() => {
    http = setUpHttp();
    api = TestBed.inject(StatsApi);
  });

  afterEach(() => http.verify());

  it('occupancy GETs /stats/occupancy with from, to, groupBy and the optional courtId', () => {
    api.occupancy({ from: '2026-11-01', to: '2026-11-30', groupBy: 'day' }).subscribe();
    api
      .occupancy({ from: '2026-11-01', to: '2026-11-30', groupBy: 'month', courtId: 3 })
      .subscribe();

    const [all, one] = http.match((r) => r.url === `${API}/stats/occupancy`);
    expect(all.request.method).toBe('GET');
    expect(all.request.params.toString()).toBe('from=2026-11-01&to=2026-11-30&groupBy=day');
    expect(one.request.params.toString()).toBe(
      'from=2026-11-01&to=2026-11-30&groupBy=month&courtId=3',
    );
  });

  it('day GETs /stats/occupancy/day for the date', () => {
    api.day('2026-11-12').subscribe();

    const req = http.expectOne((r) => r.url === `${API}/stats/occupancy/day`);
    expect(req.request.params.get('date')).toBe('2026-11-12');
  });
});
