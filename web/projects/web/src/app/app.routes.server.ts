import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Only stories, profiles and About, which search engines index, are rendered on the server.
 * Everything else depends on the session, which lives in localStorage, so it renders in the browser.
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
    'level-up',
    'level-up/body',
    'community',
    'community/**',
    'nutrition',
    'business',
    'relationships',
    'write',
    'write/:id',
    'home',
    'explore',
    'notifications',
    'settings/**',
    ':username/likes',
    ':username/followers',
    ':username/following',
  ].map((path): ServerRoute => ({ path, renderMode: RenderMode.Client })),
  { path: 'about', renderMode: RenderMode.Server },
  { path: ':username', renderMode: RenderMode.Server },
  { path: ':username/with_replies', renderMode: RenderMode.Server },
  { path: ':username/status/:id', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Client },
];
