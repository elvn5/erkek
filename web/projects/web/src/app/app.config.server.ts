import { FetchBackend, HttpBackend, HttpRequest } from '@angular/common/http';
import { ApplicationConfig, inject, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { SITE_ORIGIN } from './core/seo.service';
import { appConfig, hydrationConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

/** Where the server reaches the API directly (inside docker: the api service), not via the public edge. */
const apiOrigin = (process.env['API_ORIGIN'] || 'http://localhost:8080').replace(/\/+$/, '');

/**
 * Sends /api/* calls straight to the API. It sits below the HTTP transfer cache, which still keys the
 * responses by their public URL, so the browser reuses them while hydrating.
 */
function apiBackend(): HttpBackend {
  const fetch = inject(FetchBackend);
  return {
    handle: (req: HttpRequest<unknown>) => {
      const url = new URL(req.url, 'http://ssr.invalid');
      return fetch.handle(
        url.pathname.startsWith('/api/') ? req.clone({ url: apiOrigin + url.pathname + url.search }) : req,
      );
    },
  };
}

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    { provide: HttpBackend, useFactory: apiBackend },
    // Canonical links and og:url use the public address, not the one the proxy reached us on.
    ...(process.env['PUBLIC_URL'] ? [{ provide: SITE_ORIGIN, useValue: process.env['PUBLIC_URL'] }] : []),
  ],
};

export const config = mergeApplicationConfig(appConfig, hydrationConfig, serverConfig);
