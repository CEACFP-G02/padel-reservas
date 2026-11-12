import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChartConfiguration, TooltipItem } from 'chart.js';

import { ChartFactory, ChartHandle } from './chart-factory';
import { LineChart, LineChartData } from './line-chart';

type LineConfig = ChartConfiguration<'line', (number | null)[], string>;

describe('LineChart', () => {
  const month: LineChartData = {
    labels: ['1', '2', '3'],
    series: [{ name: 'Ocupación', values: [38, 41.5, null] }],
  };

  let handle: ChartHandle;
  let update: ReturnType<typeof vi.fn<() => void>>;
  let destroy: ReturnType<typeof vi.fn<() => void>>;
  let factory: { create: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<LineChart>;

  function render(data: LineChartData = month) {
    update = vi.fn<() => void>();
    destroy = vi.fn<() => void>();
    handle = { data: { labels: [], datasets: [] }, options: {}, update, destroy };
    factory = {
      create: vi.fn((_canvas: HTMLCanvasElement, config: LineConfig) => {
        handle.data = config.data;
        handle.options = config.options ?? {};
        return handle;
      }),
    };
    TestBed.configureTestingModule({
      imports: [LineChart],
      providers: [{ provide: ChartFactory, useValue: factory }],
    });
    fixture = TestBed.createComponent(LineChart);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('yFormat', 'percent');
    fixture.detectChanges();
  }

  const config = () => factory.create.mock.calls[0][1] as LineConfig;

  it('creates one chart on its canvas once rendered, with the labels and a smooth teal series', () => {
    render();

    expect(factory.create).toHaveBeenCalledTimes(1);
    expect(factory.create.mock.calls[0][0]).toBeInstanceOf(HTMLCanvasElement);
    expect(config().type).toBe('line');
    expect(config().data.labels).toEqual(['1', '2', '3']);
    const [series] = config().data.datasets;
    expect(series.label).toBe('Ocupación');
    expect(series.data).toEqual([38, 41.5, null]);
    expect(series.borderColor).toBe('#0F766E');
    expect(series.fill).toBe(true);
    expect(series.tension).toBe(0.35);
    expect(series.pointRadius).toBe(0);
    expect(series.pointHoverRadius).toBeGreaterThan(0);
    expect(series.spanGaps).toBe(false);
  });

  it('scales a percentage axis from 0 to 100, responsive and without a fixed aspect ratio', () => {
    render();
    const options = config().options!;

    expect(options.responsive).toBe(true);
    expect(options.maintainAspectRatio).toBe(false);
    expect(options.scales?.['y']?.min).toBe(0);
    expect(options.scales?.['y']?.max).toBe(100);
  });

  it('formats ticks and tooltips as percentages', () => {
    render();
    const options = config().options!;
    const tick = (options.scales?.['y']?.ticks as { callback: (value: number) => string }).callback;
    const label = options.plugins?.tooltip?.callbacks?.label as (
      item: TooltipItem<'line'>,
    ) => string;

    expect(tick(40)).toBe('40 %');
    expect(label({ parsed: { y: 38 } } as TooltipItem<'line'>)).toBe('38 %');
    expect(label({ parsed: { y: 41.46 } } as TooltipItem<'line'>)).toBe('41 %');
  });

  it('draws a second series in amber and shows the legend only then', () => {
    render({
      labels: ['a', 'b'],
      series: [
        { name: 'Pista 1', values: [10, 20] },
        { name: 'Pista 2', values: [30, 40] },
      ],
    });

    expect(config().data.datasets.map((d) => d.borderColor)).toEqual(['#0F766E', '#F59E0B']);
    expect(config().options?.plugins?.legend?.display).toBe(true);
    TestBed.resetTestingModule();
    render();
    expect(config().options?.plugins?.legend?.display).toBe(false);
  });

  it('updates the same chart when its data changes', () => {
    render();

    fixture.componentRef.setInput('data', {
      labels: ['x', 'y'],
      series: [{ name: 'Ocupación', values: [1, 2] }],
    });
    fixture.detectChanges();

    expect(factory.create).toHaveBeenCalledTimes(1);
    expect(handle.data.labels).toEqual(['x', 'y']);
    expect(handle.data.datasets[0].data).toEqual([1, 2]);
    expect(update).toHaveBeenCalled();
  });

  it('destroys the chart with the component', () => {
    render();

    fixture.destroy();

    expect(destroy).toHaveBeenCalled();
  });
});
