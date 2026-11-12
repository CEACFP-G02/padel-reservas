import { Injectable } from '@angular/core';
import {
  CategoryScale,
  Chart,
  ChartConfiguration,
  ChartData,
  ChartOptions,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

/** What the app needs of a chart: its data and options, to update them, and to destroy it. */
export interface ChartHandle {
  data: ChartData<'line', (number | null)[], string>;
  options: ChartOptions<'line'>;
  update(): void;
  destroy(): void;
}

let registered = false;

/** Creates Chart.js line charts (registering only the pieces they use); specs replace it to skip the canvas. */
@Injectable({ providedIn: 'root' })
export class ChartFactory {
  create(
    canvas: HTMLCanvasElement,
    config: ChartConfiguration<'line', (number | null)[], string>,
  ): ChartHandle {
    if (!registered) {
      Chart.register(
        LineController,
        LineElement,
        PointElement,
        LinearScale,
        CategoryScale,
        Filler,
        Tooltip,
        Legend,
      );
      registered = true;
    }
    return new Chart(canvas, config);
  }
}
