import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { API_BASE, authInterceptor, provideErkekTheme } from '@erkek/shared';
import { ConfirmationService, MessageService } from 'primeng/api';
import { environment } from '../environments/environment';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    { provide: API_BASE, useValue: environment.apiBase },
    provideErkekTheme(),
    MessageService,
    ConfirmationService,
  ],
};

/**
 * Hydration (reusing the server-rendered DOM and its HTTP responses) for visitors without a session.
 * The server always renders signed out, so for a signed-in reader the page re-renders in the browser
 * with their own state (liked, following) instead of hydrating mismatching markup.
 */
export const hydrationConfig: ApplicationConfig = {
  providers: [provideClientHydration(withEventReplay())],
};
