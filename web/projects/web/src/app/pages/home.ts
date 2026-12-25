import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SocialApi } from '@erkek/shared';
import { ComposeService } from '../core/compose.service';
import { TPipe } from '../core/i18n/i18n';
import { FeedList, FeedLoader } from '../ui/feed-list';
import { PageHeader } from '../ui/page-header';

@Component({
  selector: 'app-home',
  imports: [FormsModule, PageHeader, FeedList, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header class="home-header">
      <div class="home-search">
        <form class="search" role="search" (ngSubmit)="search()">
          <i class="pi pi-search"></i>
          <input
            name="q"
            [placeholder]="'Search' | t"
            [(ngModel)]="query"
            [attr.aria-label]="'Search' | t"
            autocomplete="off"
          />
          @if (query) {
            <button type="button" class="search-clear" [attr.aria-label]="'Clear' | t" (click)="query = ''">
              <i class="pi pi-times"></i>
            </button>
          }
        </form>
      </div>
    </app-page-header>
    <h1 class="sr-only">{{ 'Stories' | t }}</h1>
    <app-feed
      [blog]="true"
      [loader]="loader"
      [emptyTitle]="'No posts yet' | t"
      [emptyText]="'Be the first: write a story.' | t"
    />
  `,
})
export class HomePage {
  private readonly api = inject(SocialApi);
  private readonly router = inject(Router);
  /** Search box text; submitting opens Explore with the results. */
  protected query = '';
  /** Every story, newest first. */
  protected readonly loader: FeedLoader = (cursor) => this.api.feed('for_you', cursor);
  private readonly feed = viewChild.required(FeedList);

  constructor() {
    // New top-level posts appear at the top.
    inject(ComposeService)
      .posted.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        if (!p.replyToId) this.feed().prepend(p);
      });
  }

  protected search(): void {
    const q = this.query.trim();
    if (q) this.router.navigate(['/explore'], { queryParams: { q } });
  }
}
