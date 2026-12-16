import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ActiveClubStore } from './active-club.store';
import { whenClubSwitches } from './club-switch';

@Injectable({ providedIn: 'root' })
class CachingFacade {
  readonly resets = vi.fn();

  constructor() {
    whenClubSwitches(() => this.resets());
  }
}

describe('whenClubSwitches', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('does nothing for the club active when it starts', () => {
    TestBed.inject(ActiveClubStore).select(1);
    const facade = TestBed.inject(CachingFacade);

    TestBed.tick();

    expect(facade.resets).not.toHaveBeenCalled();
  });

  it('resets once on each change of the active club, also when it is cleared', () => {
    const store = TestBed.inject(ActiveClubStore);
    store.select(1);
    const facade = TestBed.inject(CachingFacade);
    TestBed.tick();

    store.select(2);
    TestBed.tick();
    expect(facade.resets).toHaveBeenCalledTimes(1);

    store.select(2);
    TestBed.tick();
    expect(facade.resets).toHaveBeenCalledTimes(1);

    store.clear();
    TestBed.tick();
    expect(facade.resets).toHaveBeenCalledTimes(2);
  });
});
