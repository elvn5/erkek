import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, HomeTab, SocialApi } from '@erkek/shared';
import { ComposeService } from '../core/compose.service';
import { Avatar } from '../ui/avatar';
import { FeedList, FeedLoader } from '../ui/feed-list';
import { PageHeader } from '../ui/page-header';

const TAB_KEY = 'erkek.homeTab';

@Component({
  selector: 'app-home',
  imports: [FormsModule, RouterLink, PageHeader, Avatar, FeedList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header class="home-header">
      <div class="home-search">
        <form class="search" role="search" (ngSubmit)="search()">
          <i class="pi pi-search"></i>
          <input name="q" placeholder="Search" [(ngModel)]="query" aria-label="Search" autocomplete="off" />
          @if (query) {
            <button type="button" class="search-clear" aria-label="Clear" (click)="query = ''">
              <i class="pi pi-times"></i>
            </button>
          }
        </form>
      </div>
      <nav class="tabs" role="tablist">
        <button type="button" role="tab" [class.active]="tab() === 'for_you'" (click)="select('for_you')">
          <span>For you</span>
        </button>
        <button type="button" role="tab" [class.active]="tab() === 'following'" (click)="select('following')">
          <span>Following</span>
        </button>
      </nav>
    </app-page-header>
    <div class="inline-composer">
      <a class="write-prompt" routerLink="/write">
        @if (auth.user(); as me) {
          <app-avatar [user]="me" [link]="false" />
        }
        <span class="write-prompt-text">Write a story…</span>
        <span class="write-prompt-btn"><i class="pi pi-pen-to-square"></i> Write</span>
      </a>
    </div>
    <app-feed
      class="blog-feed"
      [blog]="true"
      [loader]="loader()"
      [emptyTitle]="tab() === 'following' ? 'Welcome to your timeline' : 'No posts yet'"
      [emptyText]="
        tab() === 'following'
          ? 'Posts from you and the accounts you follow show up here. Find people in Explore.'
          : 'Be the first: write a story.'
      "
    />
  `,
})
export class HomePage {
  private readonly api = inject(SocialApi);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  /** Search box text; submitting opens Explore with the results. */
  protected query = '';
  protected readonly tab = signal<HomeTab>(
    (localStorage.getItem(TAB_KEY) as HomeTab | null) === 'following' ? 'following' : 'for_you',
  );
  protected readonly loader = computed<FeedLoader>(() => {
    const tab = this.tab();
    return (cursor) => this.api.feed(tab, cursor);
  });
  private readonly feed = viewChild.required(FeedList);

  constructor() {
    // New top-level posts appear at the top of both timelines.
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

  protected select(tab: HomeTab): void {
    if (tab === this.tab()) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    localStorage.setItem(TAB_KEY, tab);
    this.tab.set(tab);
  }
}
