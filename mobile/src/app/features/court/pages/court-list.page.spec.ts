import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';

import { Court, Schedule } from '../../../shared/models';
import { courtFixture, scheduleFixture } from '../../../testing/fixtures';
import { textOf } from '../../../testing/text';
import { CourtFacade } from '../court.facade';
import { ActiveClubStore } from '../../../core/club/active-club.store';
import { CourtListPage } from './court-list.page';

describe('CourtListPage', () => {
  let facade: {
    courts: WritableSignal<Court[]>;
    schedules: WritableSignal<Record<number, Schedule>>;
    loading: WritableSignal<boolean>;
    error: WritableSignal<string | null>;
    listCourts: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
  };

  function render(state: { courts?: Court[]; schedules?: Record<number, Schedule>; loading?: boolean; error?: string } = {}) {
    facade = {
      courts: signal(state.courts ?? []),
      schedules: signal(state.schedules ?? {}),
      loading: signal(state.loading ?? false),
      error: signal(state.error ?? null),
      listCourts: vi.fn().mockResolvedValue(undefined),
      refresh: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      imports: [CourtListPage],
      providers: [provideRouter([]), provideIonicAngular(), { provide: CourtFacade, useValue: facade }],
    });
    const fixture = TestBed.createComponent(CourtListPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const all = (id: string) => [...element.querySelectorAll(`[data-testid="${id}"]`)];
    return { fixture, element, all, q: (id: string) => element.querySelector(`[data-testid="${id}"]`) };
  }

  const plain = (text: string) => text.replace(/\s/g, ' ');

  it('uses the brand mark for each court and for the empty state', () => {
    const { element, fixture } = render({ courts: [courtFixture()] });
    expect(element.querySelector('.court-icon app-brand-mark')).not.toBeNull();

    facade.courts.set([]);
    fixture.detectChanges();
    expect(element.querySelector('[data-testid="empty"] app-brand-mark')).not.toBeNull();
  });

  it('loads the courts', () => {
    render();
    expect(facade.listCourts).toHaveBeenCalled();
  });

  it('lists each court with its kind and, when it has a schedule, the price chip', () => {
    const { all } = render({
      courts: [courtFixture({ id: 1, name: 'PC-01' }), courtFixture({ id: 2, name: 'PE-02', indoor: false })],
      schedules: { 1: scheduleFixture() },
    });

    const items = all('court');
    expect(items.map((item) => plain(textOf(item)))).toEqual([
      'PC-01 Cristal · Cubierta 14,00 €/turno · 60 min',
      'PE-02 Cristal · Exterior',
    ]);
    expect(items[0].getAttribute('href')).toBe('/1');
    expect(all('price-chip')).toHaveLength(1);
  });

  it('shows a skeleton while the first load is running', () => {
    const { all, q } = render({ loading: true });

    expect(all('skeleton').length).toBeGreaterThan(0);
    expect(q('empty')).toBeNull();
  });

  it('shows the error with Reintentar', () => {
    const { q } = render({ error: 'No se pudieron cargar las pistas.' });

    expect(textOf(q('load-error'))).toContain('No se pudieron cargar las pistas.');
    expect(q('empty')).toBeNull();
    (q('retry') as HTMLElement).click();
    expect(facade.refresh).toHaveBeenCalled();
  });

  it('shows the empty state only when the API returned no courts', () => {
    const { q } = render();

    expect(textOf(q('empty'))).toBe('No hay pistas disponibles.');
  });

  it('pull-to-refresh reloads and completes the refresher', async () => {
    const { fixture, element } = render({ courts: [courtFixture()] });
    const complete = vi.fn();

    element.querySelector('ion-refresher')!.dispatchEvent(new CustomEvent('ionRefresh', { detail: { complete } }));
    await fixture.whenStable();

    expect(facade.refresh).toHaveBeenCalled();
    expect(complete).toHaveBeenCalled();
  });

  it('reloads the courts on entering only after the active club changed', () => {
    const { fixture } = render();
    facade.listCourts.mockClear();

    fixture.componentInstance.ionViewWillEnter();
    expect(facade.listCourts).not.toHaveBeenCalled();

    const store = TestBed.inject(ActiveClubStore);
    store.select((store.activeClubId() ?? 0) + 1);
    fixture.componentInstance.ionViewWillEnter();
    expect(facade.listCourts).toHaveBeenCalledTimes(1);
    localStorage.clear();
  });
});
