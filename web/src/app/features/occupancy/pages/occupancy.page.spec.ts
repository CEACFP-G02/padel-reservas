import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { DayOccupancy, IsoDate, SlotOccupancy } from '../../../shared/models';
import { ManualBookingDialog } from '../../booking/pages/manual-booking.dialog';
import { OccupancyFacade, OccupancyKpis } from '../occupancy.facade';
import { OccupancyPage } from './occupancy.page';

describe('OccupancyPage', () => {
  const slot = (start: string, end: string, booked: number): SlotOccupancy => ({
    start,
    end,
    openCourts: 2,
    bookedCourts: booked,
    courts: [
      { courtId: 1, name: 'PC-01', status: booked > 0 ? 'BOOKED' : 'FREE' },
      { courtId: 2, name: 'PC-02', status: 'FREE' },
    ],
  });
  const day: DayOccupancy = {
    date: '2026-11-12',
    totalAvailable: 60,
    totalBooked: 23,
    slots: [slot('08:00', '09:00', 1), slot('09:00', '10:00', 0), slot('18:00', '19:00', 2)],
  };

  let facade: {
    date: ReturnType<typeof signal<IsoDate>>;
    day: ReturnType<typeof signal<DayOccupancy | null>>;
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    kpis: ReturnType<typeof signal<OccupancyKpis | null>>;
    load: ReturnType<typeof vi.fn>;
    nextDay: ReturnType<typeof vi.fn>;
    prevDay: ReturnType<typeof vi.fn>;
    today: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let snackBar: { open: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<OccupancyPage>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 12, 8, 30));
  });

  afterEach(() => vi.useRealTimers());

  function render(current: DayOccupancy | null = day) {
    facade = {
      date: signal<IsoDate>(current?.date ?? '2026-11-12'),
      day: signal(current),
      loading: signal(false),
      error: signal<string | null>(null),
      kpis: signal<OccupancyKpis | null>(current ? { booked: 23, free: 37, occupancy: 38 } : null),
      load: vi.fn().mockResolvedValue(undefined),
      nextDay: vi.fn().mockResolvedValue(undefined),
      prevDay: vi.fn().mockResolvedValue(undefined),
      today: vi.fn().mockResolvedValue(undefined),
      refresh: vi.fn().mockResolvedValue(undefined),
    };
    dialog = { open: vi.fn() };
    snackBar = { open: vi.fn() };
    TestBed.configureTestingModule({
      imports: [OccupancyPage],
      providers: [
        provideSpanishLocale(),
        provideNativeDateAdapter(),
        { provide: OccupancyFacade, useValue: facade },
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    fixture = TestBed.createComponent(OccupancyPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const byTestId = (element: HTMLElement, id: string) =>
    element.querySelector(`[data-testid="${id}"]`) as HTMLElement;
  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const rows = (element: HTMLElement) => [...element.querySelectorAll('app-slot-row')];
  const header = (element: HTMLElement, index: number) =>
    rows(element)[index].querySelector('[data-testid="row-header"]') as HTMLButtonElement;
  const expanded = (element: HTMLElement) =>
    rows(element).map((row) =>
      row.querySelector('[data-testid="detail"]')?.classList.contains('open'),
    );
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('opens on today, with title and subtitle', () => {
    const element = render();

    expect(facade.today).toHaveBeenCalled();
    expect(text(element.querySelector('h1'))).toBe('Ocupación');
    expect(text(byTestId(element, 'subtitle'))).toBe(
      'Turnos ocupados y libres de todas las pistas',
    );
  });

  it('shows the KPIs: booked, free and occupancy', () => {
    const element = render();
    const tiles = [...element.querySelectorAll('[data-testid="kpi"]')].map((tile) => [
      text(tile.querySelector('.label')),
      text(tile.querySelector('.value')),
    ]);

    expect(tiles).toEqual([
      ['Ocupados', '23'],
      ['Libres', '37'],
      ['Ocupación', '38 %'],
    ]);
  });

  it('renders one row per slot', () => {
    const element = render();

    expect(rows(element).map((row) => text(row.querySelector('[data-testid="time"]')))).toEqual([
      '08:00–09:00',
      '09:00–10:00',
      '18:00–19:00',
    ]);
  });

  it('expands one row at a time', () => {
    const element = render();

    header(element, 0).click();
    fixture.detectChanges();
    expect(expanded(element)).toEqual([true, false, false]);

    header(element, 2).click();
    fixture.detectChanges();
    expect(expanded(element)).toEqual([false, false, true]);

    header(element, 2).click();
    fixture.detectChanges();
    expect(expanded(element)).toEqual([false, false, false]);
  });

  it('moves between days with the arrows, the Hoy chip and the date picker, collapsing the row', () => {
    const element = render();
    facade.prevDay.mockImplementation(async () => facade.date.set('2026-11-11'));
    header(element, 0).click();
    fixture.detectChanges();
    expect(expanded(element)).toEqual([true, false, false]);

    byTestId(element, 'prev-day').click();
    fixture.detectChanges();
    expect(expanded(element)).toEqual([false, false, false]);
    byTestId(element, 'next-day').click();
    byTestId(element, 'today').click();
    const input = byTestId(element, 'date') as HTMLInputElement;
    input.value = '11/20/2026';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(facade.prevDay).toHaveBeenCalled();
    expect(facade.nextDay).toHaveBeenCalled();
    expect(facade.today).toHaveBeenCalledTimes(2);
    expect(facade.load).toHaveBeenCalledWith('2026-11-20');
    expect(expanded(element)).toEqual([false, false, false]);
  });

  it('shows skeleton rows while loading the first time', () => {
    const element = render(null);
    facade.loading.set(true);
    fixture.detectChanges();

    expect(element.querySelectorAll('[data-testid="skeleton-row"]').length).toBeGreaterThan(0);
    expect(element.textContent).not.toContain('No hay pistas abiertas este día');
  });

  it('shows the empty state when no court opens', () => {
    const element = render({ ...day, totalAvailable: 0, totalBooked: 0, slots: [] });

    expect(text(byTestId(element, 'empty'))).toBe('No hay pistas abiertas este día');
  });

  it('shows the error and retries', () => {
    const element = render(null);
    facade.error.set('No se pudo cargar la ocupación.');
    fixture.detectChanges();

    expect(text(byTestId(element, 'load-error'))).toContain('No se pudo cargar la ocupación.');
    byTestId(element, 'retry').click();

    expect(facade.refresh).toHaveBeenCalled();
  });

  it('has a legend', () => {
    const element = render();

    expect(
      [...element.querySelectorAll('[data-testid="legend"] .key')].map((k) => text(k)),
    ).toEqual(['Ocupado', 'Libre', 'Bloqueado', 'Cerrado']);
  });

  describe('manual booking', () => {
    const free = (element: HTMLElement, row: number) =>
      rows(element)[row].querySelector('button.chip.free') as HTMLButtonElement | null;

    it('books a free court of a slot that has not started, then refreshes', async () => {
      const element = render();
      dialog.open.mockReturnValueOnce({
        afterClosed: () => of({ userName: 'Ana López' }),
        componentInstance: { slotTaken: () => false },
      });
      header(element, 1).click();
      fixture.detectChanges();

      free(element, 1)!.click();
      await flush();

      expect(dialog.open).toHaveBeenCalledWith(ManualBookingDialog, {
        data: { courtId: 1, courtName: 'PC-01', date: '2026-11-12', start: '09:00', end: '10:00' },
      });
      expect(snackBar.open).toHaveBeenCalledWith(
        'Reserva creada para Ana López.',
        'OK',
        expect.anything(),
      );
      expect(facade.refresh).toHaveBeenCalled();
    });

    it('refreshes after a slot turned out to be taken', async () => {
      const element = render();
      dialog.open.mockReturnValueOnce({
        afterClosed: () => of(undefined),
        componentInstance: { slotTaken: () => true },
      });
      header(element, 1).click();
      fixture.detectChanges();

      free(element, 1)!.click();
      await flush();

      expect(snackBar.open).toHaveBeenCalledWith(
        'Ese turno ya estaba ocupado. Ocupación actualizada.',
        'OK',
        expect.anything(),
      );
      expect(facade.refresh).toHaveBeenCalled();
    });

    it('does not offer slots that have already started, nor past days', () => {
      let element = render();
      header(element, 0).click();
      fixture.detectChanges();
      expect(free(element, 0)).toBeNull();

      TestBed.resetTestingModule();
      element = render({ ...day, date: '2026-11-11' });
      header(element, 2).click();
      fixture.detectChanges();
      expect(free(element, 2)).toBeNull();
    });
  });
});
