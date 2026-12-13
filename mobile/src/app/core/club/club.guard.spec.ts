import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';

import { ActiveClubStore } from './active-club.store';
import { clubGuard } from './club.guard';

describe('clubGuard', () => {
  function run(activeClubId: number | null): boolean | UrlTree {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ActiveClubStore, useValue: { activeClubId: signal(activeClubId) } }],
    });
    return TestBed.runInInjectionContext(
      () => clubGuard({} as ActivatedRouteSnapshot, { url: '/tabs/wallet' } as RouterStateSnapshot) as boolean | UrlTree,
    );
  }

  it('lets a client with an active club through', () => {
    expect(run(2)).toBe(true);
  });

  it('sends a client without an active club to choose one', () => {
    const result = run(null);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/choose-club');
  });
});
