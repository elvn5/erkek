import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SocialApi, Trend, UserSummary, apiError } from '@erkek/shared';
import { ProgressSpinner } from 'primeng/progressspinner';
import { counted } from '../core/format';
import { TPipe, TryTPipe } from '../core/i18n/i18n';
import { FeedList, FeedLoader } from '../ui/feed-list';
import { UserCell } from '../ui/user-cell';

type ExploreTab = 'posts' | 'people';

/** Search with Posts / People results; trends and suggestions when the query is empty. */
@Component({
  selector: 'app-explore',
  imports: [FormsModule, RouterLink, FeedList, UserCell, ProgressSpinner, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div class="page-header-row">
        @if (q()) {
          <button type="button" class="icon-btn" [attr.aria-label]="'Back' | t" (click)="clear()">
            <i class="pi pi-arrow-left"></i>
          </button>
        }
        <form class="search grow" role="search" (ngSubmit)="submit()">
          <i class="pi pi-search"></i>
          <input
            name="q"
            [placeholder]="'Search' | t"
            [(ngModel)]="draft"
            [attr.aria-label]="'Search' | t"
            autocomplete="off"
          />
          @if (draft) {
            <button type="button" class="search-clear" [attr.aria-label]="'Clear' | t" (click)="draft = ''">
              <i class="pi pi-times"></i>
            </button>
          }
        </form>
      </div>
      <nav class="tabs" role="tablist">
        <button type="button" role="tab" [class.active]="activeTab() === 'posts'" (click)="selectTab('posts')">
          <span>{{ (q() ? 'Posts' : 'Trending') | t }}</span>
        </button>
        <button type="button" role="tab" [class.active]="activeTab() === 'people'" (click)="selectTab('people')">
          <span>{{ 'People' | t }}</span>
        </button>
      </nav>
    </header>

    @if (activeTab() === 'posts') {
      @if (q()) {
        <app-feed
          [loader]="postLoader()"
          [emptyTitle]="'No results for “{q}”' | t: { q: q() }"
          [emptyText]="'Try searching for something else.' | t"
        />
      } @else {
        @for (t of trends(); track t.tag; let i = $index) {
          <a class="trend trend-row" routerLink="/explore" [queryParams]="{ q: t.tag }">
            <span class="muted trend-meta">{{ i + 1 }} · {{ 'Trending' | t }}</span>
            <b>{{ t.tag }}</b>
            <span class="muted trend-meta">{{ posts(t.posts) }}</span>
          </a>
        } @empty {
          @if (!loading()) {
            <div class="empty">
              <h2>{{ 'Nothing is trending yet' | t }}</h2>
              <p>{{ 'Hashtags from the last 7 days show up here. Start one with #.' | t }}</p>
            </div>
          }
        }
      }
    } @else {
      @for (u of people(); track u.id) {
        <app-user-cell [user]="u" />
      } @empty {
        @if (!loading()) {
          <div class="empty">
            <h2>{{ q() ? ('No people match “{q}”' | t: { q: q() }) : ('You follow everyone already' | t) }}</h2>
            <p>{{ (q() ? 'Try a username or a name.' : 'Check back later for new people.') | t }}</p>
          </div>
        }
      }
    }
    @if (loading()) {
      <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
    }
    @if (error()) {
      <p class="feed-message">{{ error() | tryT }}</p>
    }
  `,
})
export class ExplorePage {
  private readonly api = inject(SocialApi);
  private readonly router = inject(Router);

  /** Query params, bound by the router. */
  readonly q = input('');
  readonly tab = input<ExploreTab | ''>('');

  protected draft = '';
  protected readonly activeTab = computed<ExploreTab>(() => (this.tab() === 'people' ? 'people' : 'posts'));
  protected readonly trends = signal<Trend[]>([]);
  protected readonly people = signal<UserSummary[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly postLoader = computed<FeedLoader>(() => {
    const q = this.q();
    return (cursor) => this.api.searchPosts(q, cursor);
  });
  protected posts = (n: number) => counted('{n} post|{n} posts', n);

  constructor() {
    effect(() => {
      const q = this.q();
      const tab = this.activeTab();
      this.draft = q;
      this.error.set('');
      if (tab === 'posts' && !q) this.load(this.api.trends(), (t) => this.trends.set(t));
      if (tab === 'people') {
        this.people.set([]);
        this.load(q ? this.api.searchUsers(q) : this.api.whoToFollow(), (u) => this.people.set(u));
      }
    });
  }

  private load<T>(obs: import('rxjs').Observable<T>, set: (v: T) => void): void {
    this.loading.set(true);
    obs.subscribe({
      next: (v) => {
        set(v);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiError(err));
      },
    });
  }

  protected submit(): void {
    const q = this.draft.trim();
    this.router.navigate(['/explore'], { queryParams: { q: q || null, tab: this.tab() || null } });
  }

  protected selectTab(tab: ExploreTab): void {
    this.router.navigate(['/explore'], { queryParams: { q: this.q() || null, tab: tab === 'posts' ? null : tab } });
  }

  protected clear(): void {
    this.draft = '';
    this.router.navigate(['/explore']);
  }
}
