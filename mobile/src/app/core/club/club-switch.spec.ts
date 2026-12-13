import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { clubFixture } from '../../testing/fixtures';
import { ActiveClubStore } from './active-club.store';
import { onClubSwitch, trackActiveClub } from './club-switch';

@Injectable({ providedIn: 'root' })
class CachingService {
  readonly reset = vi.fn();
  constructor() {
    onClubSwitch(() => this.reset());
  }
}

describe('club switch helpers', () => {
  afterEach(() => localStorage.clear());

  beforeEach(() => {
    localStorage.clear();
    TestBed.inject(ActiveClubStore).setClubs([clubFixture({ id: 1 }), clubFixture({ id: 2 })]);
    TestBed.inject(ActiveClubStore).select(1);
  });

  describe('onClubSwitch', () => {
    it('does not run when nothing changed', () => {
      const service = TestBed.inject(CachingService);
      TestBed.tick();
      expect(service.reset).not.toHaveBeenCalled();
    });

    it('runs once per switch, also when the club is forgotten (sign out)', () => {
      const service = TestBed.inject(CachingService);
      const store = TestBed.inject(ActiveClubStore);

      store.select(2);
      TestBed.tick();
      expect(service.reset).toHaveBeenCalledTimes(1);

      store.select(2);
      TestBed.tick();
      expect(service.reset).toHaveBeenCalledTimes(1);

      store.clear();
      TestBed.tick();
      expect(service.reset).toHaveBeenCalledTimes(2);
    });
  });

  describe('trackActiveClub', () => {
    it('reports a switch once', () => {
      const changed = TestBed.runInInjectionContext(() => trackActiveClub());
      expect(changed()).toBe(false);

      TestBed.inject(ActiveClubStore).select(2);
      expect(changed()).toBe(true);
      expect(changed()).toBe(false);
    });
  });
});
