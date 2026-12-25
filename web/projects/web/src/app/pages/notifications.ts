import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Notification, SocialApi, apiError } from '@erkek/shared';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Subscription } from 'rxjs';
import { TPipe, TryTPipe } from '../core/i18n/i18n';
import { mergeFresh } from '../core/notifications';
import { UnreadService } from '../core/unread.service';
import { NotificationList } from '../ui/notification-list';
import { PageHeader } from '../ui/page-header';

type Filter = 'all' | 'mentions';

/** How long new notifications stay highlighted before they turn read on screen. */
const READ_DELAY_MS = 900;

@Component({
  selector: 'app-notifications',
  imports: [RouterLink, PageHeader, NotificationList, ProgressSpinner, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'Notifications' | t">
      <nav class="tabs" role="tablist">
        <a role="tab" routerLink="/notifications" [class.active]="active() === 'all'"
          ><span>{{ 'All' | t }}</span></a
        >
        <a
          role="tab"
          routerLink="/notifications"
          [queryParams]="{ filter: 'mentions' }"
          [class.active]="active() === 'mentions'"
          ><span>{{ 'Mentions' | t }}</span></a
        >
      </nav>
    </app-page-header>

    @if (items().length) {
      <app-notification-list [items]="items()" />
    }

    @if (error()) {
      <p class="feed-message">{{ error() | tryT }}</p>
    } @else if (loading()) {
      <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
    } @else if (done() && items().length === 0) {
      <div class="empty">
        @if (active() === 'mentions') {
          <h2>{{ 'Nothing to see here — yet' | t }}</h2>
          <p>{{ 'When someone mentions you or replies to you, you’ll find it here.' | t }}</p>
        } @else {
          <h2>{{ 'Nothing to see here — yet' | t }}</h2>
          <p>{{ 'Likes, reposts, replies and new followers will show up here.' | t }}</p>
        }
      </div>
    }
    <div #sentinel class="feed-sentinel"></div>
  `,
})
export class NotificationsPage {
  private readonly api = inject(SocialApi);
  private readonly unread = inject(UnreadService);

  readonly filter = input<string>('');
  protected readonly active = computed<Filter>(() => (this.filter() === 'mentions' ? 'mentions' : 'all'));
  protected readonly items = signal<Notification[]>([]);
  protected readonly loading = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal('');
  private cursor: string | null = null;
  private sub?: Subscription;
  private readonly sentinel = viewChild.required<ElementRef<HTMLElement>>('sentinel');
  private io?: IntersectionObserver;

  constructor() {
    effect(() => {
      this.active();
      untracked(() => {
        this.sub?.unsubscribe();
        this.items.set([]);
        this.cursor = null;
        this.done.set(false);
        this.loading.set(false);
        this.error.set('');
        this.more();
      });
    });
    // The badge is polled: when it lights up while the page is open, bring the news in.
    effect(() => {
      if (this.unread.count() > 0) untracked(() => this.refresh());
    });
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      this.io = new IntersectionObserver((e) => e[0].isIntersecting && this.more(), { rootMargin: '600px' });
      this.io.observe(this.sentinel().nativeElement);
      destroy.onDestroy(() => this.io?.disconnect());
    });
  }

  private more(): void {
    if (this.loading() || this.done()) return;
    this.loading.set(true);
    const first = this.items().length === 0;
    this.sub = this.api.notifications(this.active(), this.cursor).subscribe({
      next: (page) => {
        this.items.update((all) => [...all, ...page.items]);
        this.cursor = page.nextCursor;
        this.done.set(!page.nextCursor);
        this.loading.set(false);
        if (first) this.markRead();
        this.checkSentinel();
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiError(err));
      },
    });
  }

  /** Merges the newest notifications into the open list. */
  private refresh(): void {
    if (!this.items().length && !this.done()) return; // the first page is still on its way
    const filter = this.active();
    this.api.notifications(filter).subscribe({
      next: (page) => {
        if (filter !== this.active()) return;
        const merged = mergeFresh(this.items(), page.items, !!page.nextCursor);
        if (!merged) {
          this.sub?.unsubscribe();
          this.loading.set(false);
          this.cursor = page.nextCursor;
          this.done.set(false);
        }
        this.items.set(merged ?? page.items);
        this.markRead();
      },
      error: () => undefined,
    });
  }

  /** Saves everything as read, then turns the rows read, which the list animates. */
  private markRead(): void {
    this.unread.markAllRead().subscribe({
      next: () =>
        setTimeout(
          () => this.items.update((all) => all.map((n) => (n.read ? n : { ...n, read: true }))),
          READ_DELAY_MS,
        ),
      error: () => undefined, // they stay unread
    });
  }

  /** An observer only reports changes: ask again in case a short page left the sentinel in view. */
  private checkSentinel(): void {
    const el = this.sentinel().nativeElement;
    this.io?.unobserve(el);
    this.io?.observe(el);
  }
}
