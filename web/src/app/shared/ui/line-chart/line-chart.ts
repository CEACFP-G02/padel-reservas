import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { ChartConfiguration, TooltipItem } from 'chart.js';

import { ChartFactory, ChartHandle } from './chart-factory';

/** Labels on the x axis and one or more series (null = gap, e.g. a future day). */
export interface LineChartData {
  labels: string[];
  series: { name: string; values: (number | null)[] }[];
}

export type LineChartFormat = 'percent';

const TEAL = '#0F766E';
const AMBER = '#F59E0B';
const COLORS = [
  { line: TEAL, fill: 'rgba(15, 118, 110, 0.12)' },
  { line: AMBER, fill: 'rgba(245, 158, 11, 0.10)' },
];

const percent = (value: number) => `${Math.round(value)} %`;

/** The Chart.js configuration of a smooth line chart: teal first series, amber second, 0–100 % axis. */
export function lineChartConfig(
  data: LineChartData,
  yFormat: LineChartFormat,
): ChartConfiguration<'line', (number | null)[], string> {
  return {
    type: 'line',
    data: {
      labels: [...data.labels],
      datasets: data.series.map((series, index) => {
        const color = COLORS[index % COLORS.length];
        return {
          label: series.name,
          data: [...series.values],
          borderColor: color.line,
          backgroundColor: color.fill,
          fill: index === 0,
          tension: 0.35,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: color.line,
          spanGaps: false,
        };
      }),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { grid: { display: false }, ticks: { autoSkip: true, maxRotation: 0 } },
        y: {
          min: 0,
          max: yFormat === 'percent' ? 100 : undefined,
          ticks: { stepSize: 25, callback: (value) => percent(Number(value)) },
          grid: { color: 'rgba(148, 163, 184, 0.25)' },
        },
      },
      plugins: {
        legend: { display: data.series.length > 1, labels: { usePointStyle: true, boxHeight: 6 } },
        tooltip: {
          callbacks: { label: (item: TooltipItem<'line'>) => percent(item.parsed.y ?? 0) },
        },
      },
    },
  };
}

/** A reusable line chart: created after the first render, updated when its inputs change, destroyed with it. */
@Component({
  selector: 'app-line-chart',
  template: `<div class="frame"><canvas #canvas></canvas></div>`,
  styles: `
    :host {
      display: block;
    }
    .frame {
      position: relative;
      height: var(--line-chart-height, 240px);
    }
  `,
})
export class LineChart {
  readonly data = input.required<LineChartData>();
  readonly yFormat = input<LineChartFormat>('percent');

  private readonly factory = inject(ChartFactory);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: ChartHandle | null = null;

  constructor() {
    afterNextRender(() => {
      this.chart = this.factory.create(
        this.canvas().nativeElement,
        lineChartConfig(untracked(this.data), untracked(this.yFormat)),
      );
    });
    effect(() => {
      const config = lineChartConfig(this.data(), this.yFormat());
      if (this.chart) {
        this.chart.data = config.data;
        this.chart.options = config.options ?? {};
        this.chart.update();
      }
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }
}
