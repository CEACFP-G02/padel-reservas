import { signal } from '@angular/core';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';

import { provideSpanishLocale } from '../../../core/locale/spanish-locale';
import { Court, CourtType, DashboardSummary } from '../../../shared/models';
import { ChartFactory } from '../../../shared/ui/line-chart/chart-factory';
import { LineChartData } from '../../../shared/ui/line-chart/line-chart';
import { CourtFacade } from '../../court/court.facade';
import { DashboardFacade, MonthHighlight } from '../dashboard.facade';
import { DashboardPage } from './dashboard.page';

describe('DashboardPage', () => {
  const summary: DashboardSummary = {
    date: '2026-06-08',
    activeCourts: 4,
    bookingsToday: 12,
    upcomingBookings: 37,
    occupancyRate: 41.7,
    revenueToday: 192,
  };

  const courts: Court[] = [
    { id: 1, name: 'PC-01', type: CourtType.GLASS, indoor: true, active: true },
    { id: 2, name: 'PE-02', type: CourtType.WALL, indoor: false, active: true },
  ];
  const monthChart: LineChartData = {
    labels: ['1', '2'],
    series: [{ name: 'Ocupación', values: [40, null] }],
  };
  const historyChart: LineChartData = {
    labels: ['oct 25', 'nov 25'],
    series: [{ name: 'Ocupación', values: [62, 30] }],
  };

  let facade: {
    summary: ReturnType<typeof signal<DashboardSummary | null>>;
    loading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    getDashboardSummary: ReturnType<typeof vi.fn>;
    courtFilter: ReturnType<typeof signal<number | null>>;
    monthSeries: ReturnType<typeof signal<LineChartData | null>>;
    historySeries: ReturnType<typeof signal<LineChartData | null>>;
    monthAverage: ReturnType<typeof signal<number | null>>;
    bestMonth: ReturnType<typeof signal<MonthHighlight | null>>;
    worstMonth: ReturnType<typeof signal<MonthHighlight | null>>;
    loadingCharts: ReturnType<typeof signal<boolean>>;
    chartError: ReturnType<typeof signal<string | null>>;
    loadOccupancyCharts: ReturnType<typeof vi.fn>;
    setCourtFilter: ReturnType<typeof vi.fn>;
  };
  let courtFacade: {
    activeCourts: ReturnType<typeof signal<Court[]>>;
    listCourts: ReturnType<typeof vi.fn>;
  };
  let charts: { create: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<DashboardPage>;

  function render(current: DashboardSummary | null = summary) {
    facade = {
      summary: signal(current),
      loading: signal(false),
      error: signal<string | null>(null),
      getDashboardSummary: vi.fn().mockResolvedValue(undefined),
      courtFilter: signal<number | null>(null),
      monthSeries: signal<LineChartData | null>(monthChart),
      historySeries: signal<LineChartData | null>(historyChart),
      monthAverage: signal<number | null>(41),
      bestMonth: signal<MonthHighlight | null>({ label: 'oct 25', occupancy: 62 }),
      worstMonth: signal<MonthHighlight | null>({ label: 'ago 25', occupancy: 18 }),
      loadingCharts: signal(false),
      chartError: signal<string | null>(null),
      loadOccupancyCharts: vi.fn().mockResolvedValue(undefined),
      setCourtFilter: vi.fn().mockResolvedValue(undefined),
    };
    courtFacade = {
      activeCourts: signal(courts),
      listCourts: vi.fn().mockResolvedValue(undefined),
    };
    charts = {
      create: vi.fn(() => ({ data: {}, options: {}, update: vi.fn(), destroy: vi.fn() })),
    };
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideSpanishLocale(),
        { provide: DashboardFacade, useValue: facade },
        { provide: CourtFacade, useValue: courtFacade },
        { provide: ChartFactory, useValue: charts },
      ],
    });
    fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const tiles = (element: HTMLElement) =>
    [...element.querySelectorAll('[data-testid="stat"]')].map((tile) => [
      tile.querySelector('[data-testid="stat-label"]')?.textContent?.trim(),
      tile.querySelector('[data-testid="stat-value"]')?.textContent?.trim(),
    ]);
  const click = (element: Element | null) => (element as HTMLButtonElement).click();

  it('loads the summary on start', () => {
    render();

    expect(facade.getDashboardSummary).toHaveBeenCalledTimes(1);
  });

  it("shows today's figures as stat tiles in Spanish", () => {
    const element = render();

    expect(element.querySelector('h1')?.textContent).toContain('Resumen de hoy');
    expect(element.querySelector('[data-testid="date"]')?.textContent?.trim()).toBe(
      'lunes, 8 de junio de 2026',
    );
    expect(tiles(element)).toEqual([
      ['Pistas activas', '4'],
      ['Reservas hoy', '12'],
      ['Próximos 7 días', '37'],
      ['Ocupación hoy', '41,7 %'],
      ['Ingresos hoy', '192,00\u00a0€'],
    ]);
  });

  it('shows a loading state while the summary loads', () => {
    const element = render(null);
    facade.loading.set(true);
    fixture.detectChanges();

    expect(element.querySelector('mat-progress-bar')).not.toBeNull();
    expect(element.textContent).toContain('Cargando resumen…');
    expect(tiles(element)).toEqual([]);
  });

  it('shows the error with a retry button', () => {
    const element = render(null);
    facade.error.set('No se pudo cargar el resumen.');
    fixture.detectChanges();

    expect(element.querySelector('[data-testid="load-error"]')?.textContent).toContain(
      'No se pudo cargar el resumen.',
    );
    click(element.querySelector('[data-testid="retry"]'));

    expect(facade.getDashboardSummary).toHaveBeenCalledTimes(2);
  });

  it('reloads on Actualizar', () => {
    const element = render();

    click(element.querySelector('[data-testid="refresh"]'));

    expect(facade.getDashboardSummary).toHaveBeenCalledTimes(2);
  });

  describe('occupancy charts', () => {
    const text = (element: Element | null | undefined) =>
      element?.textContent?.replace(/\s+/g, ' ').trim();
    const byTestId = (element: HTMLElement, id: string) =>
      element.querySelector(`[data-testid="${id}"]`);

    it('loads both charts and the active courts for the filter on start', () => {
      render();

      expect(facade.loadOccupancyCharts).toHaveBeenCalledTimes(1);
      expect(courtFacade.listCourts).toHaveBeenCalledWith(
        expect.objectContaining({ active: true }),
      );
    });

    it('shows this month with its average and the last 24 months with the best and worst month', () => {
      const element = render();

      expect(text(byTestId(element, 'month-title'))).toBe('Ocupación de este mes');
      expect(text(byTestId(element, 'month-subtitle'))).toBe('Media del mes: 41 %');
      expect(text(byTestId(element, 'history-title'))).toBe(
        'Evolución de la ocupación · últimos 24 meses',
      );
      expect(text(byTestId(element, 'history-subtitle'))).toBe(
        'Mejor mes: oct 25 (62 %) · Peor mes: ago 25 (18 %)',
      );
      expect(element.querySelectorAll('app-line-chart')).toHaveLength(2);
      const labels = charts.create.mock.calls.map(
        (call) => (call[1] as { data: { labels: string[] } }).data.labels,
      );
      expect(labels).toEqual([
        ['1', '2'],
        ['oct 25', 'nov 25'],
      ]);
    });

    it('filters both charts by court with one shared select', async () => {
      render();
      const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(
        MatSelectHarness.with({ selector: '[data-testid="court-filter"]' }),
      );

      expect(await select.getValueText()).toBe('Todas las pistas');
      await select.open();
      expect(await Promise.all((await select.getOptions()).map((o) => o.getText()))).toEqual([
        'Todas las pistas',
        'PC-01',
        'PE-02',
      ]);
      await select.clickOptions({ text: 'PE-02' });
      expect(facade.setCourtFilter).toHaveBeenCalledWith(2);

      await select.open();
      await select.clickOptions({ text: 'Todas las pistas' });
      expect(facade.setCourtFilter).toHaveBeenLastCalledWith(null);
    });

    it('shows skeletons while the charts load the first time', () => {
      const element = render();
      facade.monthSeries.set(null);
      facade.historySeries.set(null);
      facade.loadingCharts.set(true);
      fixture.detectChanges();

      expect(element.querySelectorAll('[data-testid="chart-skeleton"]')).toHaveLength(2);
      expect(element.querySelectorAll('app-line-chart')).toHaveLength(0);
    });

    it('shows the chart error with a retry', () => {
      const element = render();
      facade.monthSeries.set(null);
      facade.historySeries.set(null);
      facade.chartError.set('No se pudieron cargar las estadísticas de ocupación.');
      fixture.detectChanges();

      expect(text(byTestId(element, 'chart-error'))).toContain(
        'No se pudieron cargar las estadísticas de ocupación.',
      );
      (byTestId(element, 'chart-retry') as HTMLButtonElement).click();

      expect(facade.loadOccupancyCharts).toHaveBeenCalledTimes(2);
    });

    it('omits the subtitles when there is nothing to summarise', () => {
      const element = render();
      facade.monthAverage.set(null);
      facade.bestMonth.set(null);
      facade.worstMonth.set(null);
      fixture.detectChanges();

      expect(text(byTestId(element, 'month-subtitle'))).toBe('Sin turnos disponibles este mes');
      expect(text(byTestId(element, 'history-subtitle'))).toBe('Todavía no hay meses completos');
    });
  });
});
