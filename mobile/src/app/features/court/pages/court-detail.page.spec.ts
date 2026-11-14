import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';

import { Court, Schedule } from '../../../shared/models';
import { courtFixture, scheduleFixture } from '../../../testing/fixtures';
import { textOf } from '../../../testing/text';
import { CourtFacade } from '../court.facade';
import { CourtDetailPage } from './court-detail.page';

describe('CourtDetailPage', () => {
  let facade: {
    selected: WritableSignal<Court | null>;
    selectedSchedule: WritableSignal<Schedule | null>;
    loading: WritableSignal<boolean>;
    error: WritableSignal<string | null>;
    notFound: WritableSignal<boolean>;
    getCourt: ReturnType<typeof vi.fn>;
  };

  function render(
    state: Partial<{ court: Court | null; schedule: Schedule | null; loading: boolean; error: string; notFound: boolean }> = {},
  ) {
    facade = {
      selected: signal('court' in state ? state.court! : courtFixture()),
      selectedSchedule: signal('schedule' in state ? state.schedule! : scheduleFixture()),
      loading: signal(state.loading ?? false),
      error: signal(state.error ?? null),
      notFound: signal(state.notFound ?? false),
      getCourt: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      imports: [CourtDetailPage],
      providers: [provideRouter([]), provideIonicAngular(), { provide: CourtFacade, useValue: facade }],
    });
    const fixture = TestBed.createComponent(CourtDetailPage);
    fixture.componentRef.setInput('id', 3);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return {
      element,
      q: (id: string) => element.querySelector(`[data-testid="${id}"]`) as HTMLElement | null,
      all: (id: string) => [...element.querySelectorAll(`[data-testid="${id}"]`)],
    };
  }

  const plain = (text: string) => text.replace(/\s/g, ' ');

  it('uses the brand mark in the hero', () => {
    const { element } = render();
    expect(element.querySelector('.hero-icon app-brand-mark')).not.toBeNull();
  });

  it('loads the court of the route id', () => {
    render();
    expect(facade.getCourt).toHaveBeenCalledWith(3);
  });

  it('shows the name, kind, price and slot length', () => {
    const { q } = render();

    expect(textOf(q('name'))).toBe('Court 3');
    expect(textOf(q('kind'))).toBe('Cristal · Cubierta');
    expect(plain(textOf(q('price')))).toBe('14,00 €/turno · 60 min');
  });

  it('lists the week Monday first, closed days as Cerrado', () => {
    const { all } = render();

    const rows = all('hours-row');
    expect(rows.map(textOf)).toEqual([
      'Lun 08:00–14:00 · 17:00–22:00',
      'Mar Cerrado',
      'Mié Cerrado',
      'Jue Cerrado',
      'Vie Cerrado',
      'Sáb Cerrado',
      'Dom 09:00–14:00',
    ]);
    expect(rows[1].classList).toContain('closed');
    expect(rows[0].classList).not.toContain('closed');
  });

  it('says when the court has no schedule yet', () => {
    const { q, all } = render({ schedule: null });

    expect(textOf(q('no-schedule'))).toBe('Esta pista todavía no tiene horario.');
    expect(all('hours-row')).toHaveLength(0);
    expect(q('price')).toBeNull();
  });

  it('links to the availability search', () => {
    const { q } = render();

    const button = q('see-availability')!;
    expect(textOf(button)).toBe('Ver disponibilidad');
    expect(button.getAttribute('routerLink')).toBe('/tabs/availability');
  });

  it('shows "Pista no encontrada" on a 404', () => {
    const { q } = render({ court: null, notFound: true, error: 'Pista no encontrada.' });

    expect(textOf(q('not-found'))).toContain('Pista no encontrada');
    expect(q('name')).toBeNull();
  });

  it('shows any other error with Reintentar', () => {
    const { q } = render({ court: null, error: 'No se pudo cargar la pista.' });
    facade.getCourt.mockClear();

    expect(textOf(q('load-error'))).toContain('No se pudo cargar la pista.');
    q('retry')!.click();
    expect(facade.getCourt).toHaveBeenCalledWith(3);
  });

  it('shows a skeleton while loading', () => {
    const { all, q } = render({ court: null, loading: true });

    expect(all('skeleton').length).toBeGreaterThan(0);
    expect(q('not-found')).toBeNull();
  });
});
