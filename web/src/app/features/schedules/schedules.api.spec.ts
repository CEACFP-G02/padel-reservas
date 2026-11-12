import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Schedule } from '../../shared/models';
import { API, pageOf, setUpHttp } from '../../testing/http';
import { SchedulesApi } from './schedules.api';

describe('SchedulesApi', () => {
  const schedule: Schedule = { slotMinutes: 60, price: 14, weekdays: [] };
  let api: SchedulesApi;
  let http: HttpTestingController;

  beforeEach(() => {
    http = setUpHttp();
    api = TestBed.inject(SchedulesApi);
  });

  afterEach(() => http.verify());

  it('listActiveCourts GETs /courts with active=true in one large page', () => {
    api.listActiveCourts().subscribe();

    const req = http.expectOne((r) => r.url === `${API}/courts`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('active')).toBe('true');
    expect(req.request.params.get('size')).toBe('100');
    req.flush(pageOf([]));
  });

  it('getSchedule GETs /courts/{id}/schedule', () => {
    let result: Schedule | undefined;
    api.getSchedule(3).subscribe((s) => (result = s));

    http.expectOne(`${API}/courts/3/schedule`).flush(schedule);

    expect(result).toEqual(schedule);
  });

  it('putSchedule PUTs the whole schedule to /courts/{id}/schedule', () => {
    api.putSchedule(3, schedule).subscribe();

    const req = http.expectOne(`${API}/courts/3/schedule`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(schedule);
  });
});
