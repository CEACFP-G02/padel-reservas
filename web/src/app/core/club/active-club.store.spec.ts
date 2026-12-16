import { TestBed } from '@angular/core/testing';

import { Club } from '../../shared/models';
import { clubFixture } from '../../testing/fixtures';
import { ACTIVE_CLUB_KEY, ActiveClubStore } from './active-club.store';

const barcelona = clubFixture({ id: 1, name: 'Barcelona' });
const girona = clubFixture({ id: 3, name: 'Girona', active: false });
const valencia = clubFixture({ id: 2, name: 'Valencia' });

describe('ActiveClubStore', () => {
  const create = () => TestBed.inject(ActiveClubStore);

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('starts without clubs or an active club', () => {
    const store = create();

    expect(store.clubs()).toEqual([]);
    expect(store.activeClubId()).toBeNull();
    expect(store.activeClub()).toBeNull();
  });

  it('restores the saved active club', () => {
    localStorage.setItem(ACTIVE_CLUB_KEY, '2');

    expect(create().activeClubId()).toBe(2);
  });

  it('ignores a saved value that is not a club id', () => {
    localStorage.setItem(ACTIVE_CLUB_KEY, 'abc');

    expect(create().activeClubId()).toBeNull();
  });

  it('keeps the saved club when it is still listed and active', () => {
    localStorage.setItem(ACTIVE_CLUB_KEY, '2');
    const store = create();

    store.setClubs([barcelona, valencia]);

    expect(store.activeClubId()).toBe(2);
    expect(store.activeClub()).toEqual(valencia);
    expect(store.clubs()).toEqual([barcelona, valencia]);
  });

  it('falls back to the first active club when the saved one is inactive', () => {
    localStorage.setItem(ACTIVE_CLUB_KEY, '3');
    const store = create();

    store.setClubs([girona, valencia, barcelona]);

    expect(store.activeClubId()).toBe(2);
    expect(localStorage.getItem(ACTIVE_CLUB_KEY)).toBe('2');
  });

  it('falls back to the first active club when the saved one is gone or none was saved', () => {
    localStorage.setItem(ACTIVE_CLUB_KEY, '9');
    const store = create();

    store.setClubs([barcelona, valencia]);
    expect(store.activeClubId()).toBe(1);

    localStorage.clear();
    const fresh = TestBed.resetTestingModule().inject(ActiveClubStore);
    fresh.setClubs([girona, valencia]);
    expect(fresh.activeClubId()).toBe(2);
  });

  it('has no active club when none is active', () => {
    localStorage.setItem(ACTIVE_CLUB_KEY, '3');
    const store = create();

    store.setClubs([girona]);

    expect(store.activeClubId()).toBeNull();
    expect(localStorage.getItem(ACTIVE_CLUB_KEY)).toBeNull();
  });

  it('selects and saves a club', () => {
    const store = create();
    store.setClubs([barcelona, valencia]);

    store.select(2);

    expect(store.activeClub()).toEqual(valencia);
    expect(localStorage.getItem(ACTIVE_CLUB_KEY)).toBe('2');
  });

  it('clear forgets the clubs and the saved club', () => {
    const store = create();
    store.setClubs([barcelona, valencia]);

    store.clear();

    expect(store.clubs()).toEqual([]);
    expect(store.activeClubId()).toBeNull();
    expect(localStorage.getItem(ACTIVE_CLUB_KEY)).toBeNull();
  });

  it('still works when the storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const store = create();

    store.setClubs([barcelona] as Club[]);

    expect(store.activeClubId()).toBe(1);
  });
});
