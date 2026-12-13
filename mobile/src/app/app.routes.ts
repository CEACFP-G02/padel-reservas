import { Routes } from '@angular/router';

import { clientGuard } from './core/auth/client.guard';
import { clubGuard } from './core/club/club.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/pages/login.page').then((m) => m.LoginPage) },
  { path: 'register', loadComponent: () => import('./features/auth/pages/register.page').then((m) => m.RegisterPage) },
  {
    path: 'choose-club',
    loadComponent: () => import('./features/club/pages/choose-club.page').then((m) => m.ChooseClubPage),
    canActivate: [clientGuard],
  },
  {
    path: 'tabs',
    loadComponent: () => import('./shared/ui/tabs.page').then((m) => m.TabsPage),
    canActivate: [clientGuard, clubGuard],
    children: [
      { path: 'availability', loadChildren: () => import('./features/availability/availability.routes') },
      { path: 'bookings', loadChildren: () => import('./features/booking/booking.routes') },
      { path: 'wallet', loadChildren: () => import('./features/wallet/wallet.routes') },
      { path: 'profile', loadChildren: () => import('./features/profile/profile.routes') },
      { path: '', pathMatch: 'full', redirectTo: 'availability' },
    ],
  },
  { path: '', pathMatch: 'full', redirectTo: 'tabs/availability' },
  { path: '**', redirectTo: 'tabs/availability' },
];
