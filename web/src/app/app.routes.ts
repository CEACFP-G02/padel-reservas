import { Routes } from '@angular/router';

import { ownerGuard } from './core/auth/owner.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: '',
    loadComponent: () => import('./shared/ui/shell/shell').then((m) => m.Shell),
    canActivate: [ownerGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadChildren: () => import('./features/dashboard/dashboard.routes') },
      { path: 'availability', loadChildren: () => import('./features/occupancy/occupancy.routes') },
      { path: 'bookings', loadChildren: () => import('./features/booking/booking.routes') },
      { path: 'courts', loadChildren: () => import('./features/court/court.routes') },
      {
        path: 'schedules',
        loadComponent: () =>
          import('./features/schedules/pages/schedule-matrix.page').then((m) => m.ScheduleMatrixPage),
      },
      { path: 'courts/:courtId/schedule', redirectTo: '/schedules' },
      { path: 'courts/:courtId/blocks', loadChildren: () => import('./features/courtblock/courtblock.routes') },
      {
        path: 'blocks',
        loadComponent: () => import('./features/courtblock/pages/blocks.page').then((m) => m.BlocksPage),
      },
      { path: 'clients', loadChildren: () => import('./features/user/user.routes') },
      {
        path: 'credit-packs',
        loadChildren: () => import('./features/credit-pack/credit-pack.routes'),
      },
      {
        path: 'clubs',
        loadComponent: () => import('./features/club/pages/club-list.page').then((m) => m.ClubListPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
