import { TestBed } from '@angular/core/testing';

import { clubFixture } from '../../testing/fixtures';
import { ActiveClubStore } from './active-club.store';

describe('ActiveClubStore', () => {
  const barcelona = clubFixture({ id: 1, name: 'Barcelona' });
  const valencia = clubFixture({ id: 2, name: 'Valencia' });
  const KEY = 'padel.activeClubId';

  const store = () => TestBed.inject(ActiveClubStore);

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('starts with no clubs and no active club', () => {
    expect(store().clubs()).toEqual([]);
    expect(store().activeClubId()).toBeNull();
    expect(store().activeClub()).toBeNull();
  });

  it('restores the active club id stored next to the tokens', () => {
    localStorage.setItem(KEY, '2');
    expect(store().activeClubId()).toBe(2);
  });

  it('ignores a stored value that is not an id', () => {
    localStorage.setItem(KEY, 'abc');
    expect(store().activeClubId()).toBeNull();
  });

  it('survives a storage that throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });

    expect(store().activeClubId()).toBeNull();
    store().select(2);
    expect(store().activeClubId()).toBe(2);
  });

  it('select makes a club active and stores it', () => {
    store().setClubs([barcelona, valencia]);
    store().select(2);

    expect(store().activeClubId()).toBe(2);
    expect(store().activeClub()).toEqual(valencia);
    expect(localStorage.getItem(KEY)).toBe('2');
  });

  describe('setClubs', () => {
    it('keeps the stored club when it is still one of theirs', () => {
      localStorage.setItem(KEY, '2');
      store().setClubs([barcelona, valencia]);

      expect(store().clubs()).toEqual([barcelona, valencia]);
      expect(store().activeClub()).toEqual(valencia);
    });

    it('selects the only club automatically', () => {
      store().setClubs([valencia]);

      expect(store().activeClubId()).toBe(2);
      expect(localStorage.getItem(KEY)).toBe('2');
    });

    it('drops a stored club that is gone and auto-selects the only one left', () => {
      localStorage.setItem(KEY, '9');
      store().setClubs([barcelona]);

      expect(store().activeClubId()).toBe(1);
    });

    it('leaves the choice open when the stored club is gone and there are several', () => {
      localStorage.setItem(KEY, '9');
      store().setClubs([barcelona, valencia]);

      expect(store().activeClubId()).toBeNull();
      expect(localStorage.getItem(KEY)).toBeNull();
    });

    it('has no active club without clubs', () => {
      localStorage.setItem(KEY, '1');
      store().setClubs([]);

      expect(store().activeClubId()).toBeNull();
    });
  });

  it('clear forgets the clubs and the active club', () => {
    store().setClubs([barcelona]);
    store().clear();

    expect(store().clubs()).toEqual([]);
    expect(store().activeClubId()).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
