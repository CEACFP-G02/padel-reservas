import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';

import { routes } from './app.routes';
import { provideCurrentUserOnStartup } from './core/auth/current-user-on-startup';
import { jwtInterceptor } from './core/auth/jwt.interceptor';
import { clubInterceptor } from './core/club/club.interceptor';
import { provideSpanishLocale } from './core/locale/spanish-locale';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    // Route params (e.g. :courtId on a parent route) are bound to page inputs.
    provideRouter(
      routes,
      withComponentInputBinding(),
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
    ),
    // The club header goes after the token, so a request retried after a refresh keeps it.
    provideHttpClient(withInterceptors([jwtInterceptor, clubInterceptor])),
    provideNativeDateAdapter(),
    provideSpanishLocale(),
    provideCurrentUserOnStartup(),
  ],
};
