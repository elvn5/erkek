import { DOCUMENT, Injectable, InjectionToken, RESPONSE_INIT, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

const SITE_NAME = 'Erkek';
const DEFAULT_DESCRIPTION = 'Stories and advice from the Erkek community.';

/** Public origin of the site (https://example.com). The server can pin it with PUBLIC_URL. */
export const SITE_ORIGIN = new InjectionToken<string>('SITE_ORIGIN', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).location.origin,
});

export interface PageMeta {
  title: string;
  description?: string;
  /** Path of the page's canonical URL, e.g. /alice/status/123. */
  path: string;
  /** Absolute or root-relative image for link previews. */
  image?: string;
  type?: 'website' | 'article' | 'profile';
  /** article:published_time / modified_time. */
  published?: string;
  modified?: string | null;
  author?: string;
  /** schema.org data, rendered as JSON-LD. */
  jsonLd?: object;
}

const META_NAMES = ['description', 'robots', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'];
const META_PROPERTIES = [
  'og:site_name',
  'og:title',
  'og:description',
  'og:type',
  'og:url',
  'og:image',
  'article:published_time',
  'article:modified_time',
  'article:author',
];

/**
 * Head tags for search engines and link previews: title, description, canonical URL, Open Graph,
 * Twitter card and JSON-LD. Pages set them once their data is loaded and clear them when left.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly doc = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly origin = inject(SITE_ORIGIN).replace(/\/+$/, '');
  private readonly response = inject(RESPONSE_INIT, { optional: true });

  set(page: PageMeta): void {
    this.clear();
    const url = this.origin + page.path;
    const description = clip(page.description || DEFAULT_DESCRIPTION, 200);
    const image = page.image ? this.absolute(page.image) : '';
    const fullTitle = `${page.title} · ${SITE_NAME}`;

    this.title.setTitle(fullTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:title', content: page.title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:type', content: page.type ?? 'website' });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' });
    this.meta.updateTag({ name: 'twitter:title', content: page.title });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    if (image) {
      this.meta.updateTag({ property: 'og:image', content: image });
      this.meta.updateTag({ name: 'twitter:image', content: image });
    }
    if (page.published) this.meta.updateTag({ property: 'article:published_time', content: page.published });
    if (page.modified) this.meta.updateTag({ property: 'article:modified_time', content: page.modified });
    if (page.author) this.meta.updateTag({ property: 'article:author', content: page.author });

    this.link('canonical').setAttribute('href', url);
    if (page.jsonLd) {
      const script = this.doc.createElement('script');
      script.type = 'application/ld+json';
      script.id = 'seo-jsonld';
      // "<" is escaped so the data can never close the script element.
      script.textContent = JSON.stringify({ '@context': 'https://schema.org', ...page.jsonLd }).replace(
        /</g,
        '\\u003c',
      );
      this.doc.head.appendChild(script);
    }
  }

  /** A missing page: 404 for crawlers, and kept out of the index. */
  notFound(title: string): void {
    this.clear();
    this.title.setTitle(`${title} · ${SITE_NAME}`);
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
    if (this.response) this.response.status = 404;
  }

  clear(): void {
    for (const name of META_NAMES) this.meta.removeTag(`name="${name}"`);
    for (const property of META_PROPERTIES) this.meta.removeTag(`property="${property}"`);
    this.doc.head.querySelector('link[rel="canonical"]')?.remove();
    this.doc.getElementById('seo-jsonld')?.remove();
  }

  /** Absolute URL on this site, for og:image and JSON-LD. */
  absolute(path: string): string {
    return /^https?:\/\//.test(path) ? path : this.origin + (path.startsWith('/') ? '' : '/') + path;
  }

  private link(rel: string): HTMLLinkElement {
    let el = this.doc.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!el) {
      el = this.doc.createElement('link');
      el.rel = rel;
      this.doc.head.appendChild(el);
    }
    return el;
  }
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}
