import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Only public pages are rendered on the server: stories and profiles, which search engines index.
 * Everything else needs a session, which lives in localStorage, so it renders in the browser.
 * Fixed paths come first so `:username` does not swallow them.
 */
export const serverRoutes: ServerRoute[] = [
  ...[
    'login',
    'register',
    'forgot-password',
    'reset-password',
    'verify-email',
    'quests',
    'write',
    'write/:id',
    'home',
    'explore',
    'notifications',
    'history',
    'settings/**',
    ':username/likes',
    ':username/followers',
    ':username/following',
  ].map((path): ServerRoute => ({ path, renderMode: RenderMode.Client })),
  { path: ':username', renderMode: RenderMode.Server },
  { path: ':username/with_replies', renderMode: RenderMode.Server },
  { path: ':username/status/:id', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Client },
];
