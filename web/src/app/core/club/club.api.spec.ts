import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { clubFixture } from '../../testing/fixtures';
import { API, setUpHttp } from '../../testing/http';
import { ClubApi } from './club.api';

describe('ClubApi', () => {
  let api: ClubApi;
  let http: HttpTestingController;

  beforeEach(() => {
    http = setUpHttp();
    api = TestBed.inject(ClubApi);
  });

  afterEach(() => http.verify());

  it('lists the clubs', () => {
    let result: unknown;
    api.listClubs().subscribe((clubs) => (result = clubs));

    const req = http.expectOne(`${API}/clubs`);
    expect(req.request.method).toBe('GET');
    req.flush([clubFixture()]);

    expect(result).toEqual([clubFixture()]);
  });

  it('creates a club', () => {
    api.createClub({ name: 'Girona' }).subscribe();

    const req = http.expectOne(`${API}/clubs`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Girona' });
    req.flush(clubFixture({ id: 3, name: 'Girona' }));
  });

  it('updates a club', () => {
    api.updateClub(3, { active: false }).subscribe();

    const req = http.expectOne(`${API}/clubs/3`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ active: false });
    req.flush(clubFixture({ id: 3, active: false }));
  });
});
