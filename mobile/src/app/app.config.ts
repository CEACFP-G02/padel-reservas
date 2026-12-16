import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { PreloadAllModules, RouteReuseStrategy, provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';

import { routes } from './app.routes';
import { provideCurrentUserOnStartup } from './core/auth/current-user-on-startup';
import { jwtInterceptor } from './core/auth/jwt.interceptor';
import { clubInterceptor } from './core/club/club.interceptor';
import { overlayAnimations } from './shared/ui/overlay-animations';

export const ionicConfig: NonNullable<Parameters<typeof provideIonicAngular>[0]> = {
  // Lets modal componentProps feed signal inputs (BookingConfirmModalComponent).
  useSetInputAPI: true,
  // Every modal and alert fades in and out the same way.
  ...overlayAnimations,
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(ionicConfig),
    provideRouter(routes, withPreloading(PreloadAllModules), withComponentInputBinding()),
    // Club after JWT: a request the JWT interceptor retries after a refresh goes through it again.
    provideHttpClient(withInterceptors([jwtInterceptor, clubInterceptor])),
    provideCurrentUserOnStartup(),
  ],
};
