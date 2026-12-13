import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { clubFixture } from '../../testing/fixtures';
import { ClubApi } from './club.api';

describe('ClubApi', () => {
  const api = environment.apiBaseUrl;
  let clubs: ClubApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    clubs = TestBed.inject(ClubApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('listPublicClubs GETs /clubs/public', () => {
    let result;
    clubs.listPublicClubs().subscribe((list) => (result = list));
    const req = http.expectOne(`${api}/clubs/public`);
    expect(req.request.method).toBe('GET');
    req.flush([clubFixture()]);
    expect(result).toEqual([clubFixture()]);
  });

  it('joinClub POSTs /me/clubs/{id} without a body and returns their clubs', () => {
    let result;
    clubs.joinClub(2).subscribe((list) => (result = list));
    const req = http.expectOne(`${api}/me/clubs/2`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush([clubFixture(), clubFixture({ id: 2, name: 'Valencia' })]);
    expect(result).toHaveLength(2);
  });
});
