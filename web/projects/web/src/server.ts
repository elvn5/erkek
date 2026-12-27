import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

/**
 * Node server of the web app. Public pages (stories, profiles) are rendered here for search engines;
 * the rest is served as the client-side app (see app.routes.server.ts). In production Caddy sends
 * /api/* to the API directly, so this server only sees page and asset requests.
 *
 * Environment: PORT (4000), API_ORIGIN (API base for server-side requests), PUBLIC_URL (canonical
 * origin), NG_ALLOWED_HOSTS (Host headers allowed to render; others fall back to client rendering),
 * NG_TRUST_PROXY_HEADERS (X-Forwarded-* headers set by Caddy; an untrusted one also forces client rendering).
 */
const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.disable('x-powered-by');
const angularApp = new AngularNodeAppEngine();

const apiOrigin = (process.env['API_ORIGIN'] || 'http://localhost:8080').replace(/\/+$/, '');
const publicUrl = (process.env['PUBLIC_URL'] || '').replace(/\/+$/, '');

// Stories (/<user>/status/<id>), profiles (/<user>) and /about are public and server-rendered; everything
// else needs an account and has nothing for crawlers.
const ROBOTS = `User-agent: *
Disallow: /api/
Disallow: /home
Disallow: /explore
Disallow: /notifications
Disallow: /settings
Disallow: /quests
Disallow: /level-up
Disallow: /nutrition$
Disallow: /business$
Disallow: /relationships$
Disallow: /write
Disallow: /login
Disallow: /register
Disallow: /forgot-password
Disallow: /reset-password
Disallow: /verify-email
Disallow: /*/likes
Disallow: /*/followers
Disallow: /*/following
Allow: /
`;

app.get('/robots.txt', (req, res) => {
  // The Sitemap line must be an absolute URL.
  const origin = publicUrl || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600');
  res.send(`${ROBOTS}\nSitemap: ${origin}/sitemap.xml\n`);
});

// The API builds the sitemap from the database (posts and their authors' profiles).
app.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const upstream = await fetch(`${apiOrigin}/api/v1/sitemap.xml`);
    res.status(upstream.status).type('application/xml');
    res.set('Cache-Control', upstream.headers.get('cache-control') ?? 'no-cache');
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch (err) {
    next(err);
  }
});

// Hashed bundles never change; anything else (favicon) is revalidated.
app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, path) => {
      const hashed = /-[A-Z0-9]{8}\.(js|css|woff2?)$/.test(path) || /\/media\//.test(path);
      res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }),
);

app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(`Erkek web (SSR) listening on http://localhost:${port}`);
  });
}

/** Request handler used by the Angular CLI (dev server and build). */
export const reqHandler = createNodeRequestHandler(app);
