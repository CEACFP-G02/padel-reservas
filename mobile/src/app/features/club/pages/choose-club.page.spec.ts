import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';

import { AuthFacade } from '../../../core/auth/auth.facade';
import { ClubFacade } from '../../../core/club/club.facade';
import { Club } from '../../../shared/models';
import { clubFixture } from '../../../testing/fixtures';
import { textOf } from '../../../testing/text';
import { ChooseClubPage } from './choose-club.page';

describe('ChooseClubPage', () => {
  const barcelona = clubFixture({ id: 1, name: 'Barcelona' });
  const valencia = clubFixture({ id: 2, name: 'Valencia' });
  let clubs: {
    clubs: WritableSignal<Club[]>;
    activeClubId: WritableSignal<number | null>;
    joinable: WritableSignal<Club[]>;
    loading: WritableSignal<boolean>;
    error: WritableSignal<string | null>;
    loadMyClubs: ReturnType<typeof vi.fn>;
    listPublicClubs: ReturnType<typeof vi.fn>;
    joinClub: ReturnType<typeof vi.fn>;
    select: ReturnType<typeof vi.fn>;
  };
  let logout: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    clubs = {
      clubs: signal([barcelona, valencia]),
      activeClubId: signal(null),
      joinable: signal([]),
      loading: signal(false),
      error: signal(null),
      loadMyClubs: vi.fn().mockResolvedValue(undefined),
      listPublicClubs: vi.fn().mockResolvedValue(undefined),
      joinClub: vi.fn().mockResolvedValue(true),
      select: vi.fn((id: number) => clubs.activeClubId.set(id)),
    };
    logout = vi.fn();
  });

  async function render() {
    TestBed.configureTestingModule({
      imports: [ChooseClubPage],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        { provide: ClubFacade, useValue: clubs },
        { provide: AuthFacade, useValue: { logout } },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(ChooseClubPage);
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return { navigate, q: (id: string) => element.querySelector(`[data-testid="${id}"]`) as HTMLElement | null, element };
  }

  it('reloads their clubs and lists them to pick the active one', async () => {
    const { q, element, navigate } = await render();

    expect(clubs.loadMyClubs).toHaveBeenCalled();
    expect(element.querySelector('ion-title')?.textContent).toContain('Elige tu club');
    expect(textOf(q('club-1'))).toContain('Barcelona');
    expect(textOf(q('club-2'))).toContain('Valencia');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('makes the picked club active and goes to the tabs', async () => {
    const { q, navigate } = await render();

    q('club-2')!.click();

    expect(clubs.select).toHaveBeenCalledWith(2);
    expect(navigate).toHaveBeenCalledWith('/tabs/availability');
  });

  it('goes straight on when a club is active after loading (e.g. their only one)', async () => {
    clubs.loadMyClubs.mockImplementation(async () => {
      clubs.clubs.set([valencia]);
      clubs.activeClubId.set(2);
    });
    const { navigate } = await render();

    expect(navigate).toHaveBeenCalledWith('/tabs/availability');
  });

  describe('a client without clubs', () => {
    beforeEach(() => {
      clubs.clubs.set([]);
      clubs.joinable.set([barcelona, valencia]);
    });

    it('offers the public clubs to join', async () => {
      const { q } = await render();

      expect(clubs.listPublicClubs).toHaveBeenCalled();
      expect(textOf(q('no-clubs'))).toContain('Aún no perteneces a ningún club');
      expect(textOf(q('join-2'))).toContain('Valencia');
    });

    it('joins one and goes to the tabs', async () => {
      clubs.joinClub.mockImplementation(async (id: number) => {
        clubs.clubs.set([valencia]);
        clubs.activeClubId.set(id);
        return true;
      });
      const { q, navigate } = await render();

      q('join-2')!.click();

      await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/tabs/availability'));
      expect(clubs.joinClub).toHaveBeenCalledWith(2);
    });

    it('stays when the join fails, showing the error', async () => {
      clubs.joinClub.mockImplementation(async () => {
        clubs.error.set('Ese club ya no está disponible.');
        return false;
      });
      const { q, navigate } = await render();

      q('join-2')!.click();
      await Promise.resolve();

      expect(navigate).not.toHaveBeenCalled();
    });
  });

  it('shows a loading error with Reintentar', async () => {
    clubs.clubs.set([]);
    clubs.error.set('No se pudieron cargar tus clubes.');
    const { q } = await render();
    clubs.loadMyClubs.mockClear();

    expect(textOf(q('load-error'))).toContain('No se pudieron cargar tus clubes.');
    q('retry')!.click();
    expect(clubs.loadMyClubs).toHaveBeenCalled();
  });

  it('lets them sign out', async () => {
    const { q } = await render();
    q('logout')!.click();
    expect(logout).toHaveBeenCalled();
  });
});
