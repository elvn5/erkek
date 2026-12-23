import { Directive, ResourceRef, effect, inject, input } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { toPage } from '../format';

export const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

/** Search and paging kept in the URL (?q=&page=), so Back and reload return to the same list. */
@Directive()
export abstract class ListPage<T extends { items: unknown[]; total: number }> {
  protected readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly q = input('', { transform: (v: string | undefined) => v ?? '' });
  readonly page = input(1, { transform: toPage });
  protected readonly pageSize = PAGE_SIZE;
  protected abstract readonly list: ResourceRef<T | undefined>;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // Deleting the last item of the last page leaves it empty: step back to one that exists.
    effect(() => {
      const data = this.list.hasValue() ? this.list.value() : undefined;
      if (data && !data.items.length && data.total > 0) this.goTo(Math.ceil(data.total / PAGE_SIZE));
    });
  }

  protected search(text: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.setQuery({ q: text.trim() || null, page: null }, true), SEARCH_DELAY_MS);
  }

  protected goTo(page: number): void {
    this.setQuery({ page: page > 1 ? page : null });
  }

  protected setQuery(queryParams: Params, replaceUrl = false): void {
    clearTimeout(this.timer);
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge', replaceUrl });
  }
}
