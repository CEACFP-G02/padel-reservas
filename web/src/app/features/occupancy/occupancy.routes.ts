import { Routes } from '@angular/router';

export default [
  {
    path: '',
    loadComponent: () => import('./pages/occupancy.page').then((m) => m.OccupancyPage),
  },
] satisfies Routes;
