import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Notification, SocialApi, apiError } from '@erkek/shared';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Subscription } from 'rxjs';
import { TPipe, TryTPipe } from '../core/i18n/i18n';
import { LiveNotifications } from '../core/live-notifications.service';
import { append, mergeFresh } from '../core/notifications';
import { NotificationList } from '../ui/notification-list';
import { PageHeader } from '../ui/page-header';

/** How long new notifications stay highlighted before they turn read on screen. */
const READ_DELAY_MS = 900;

@Component({
  selector: 'app-notifications',
  imports: [PageHeader, NotificationList, ProgressSpinner, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header tone="notifications" [title]="'Notifications' | t" />

    @if (items().length) {
      <app-notification-list [items]="items()" />
    }

    @if (error()) {
      <p class="feed-message">{{ error() | tryT }}</p>
    } @else if (loading()) {
      <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
    } @else if (done() && items().length === 0) {
      <div class="empty">
        <h2>{{ 'Nothing to see here — yet' | t }}</h2>
        <p>{{ 'Likes, reposts, replies and new followers will show up here.' | t }}</p>
      </div>
    }
    <div #sentinel class="feed-sentinel"></div>
  `,
})
export class NotificationsPage {
  private readonly api = inject(SocialApi);
  private readonly live = inject(LiveNotifications);

  protected readonly items = signal<Notification[]>([]);
  protected readonly loading = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal('');
  private cursor: string | null = null;
  private sub?: Subscription;
  /** Loaded while the tab was hidden, so not read yet. */
  private unseen = false;
  private readonly sentinel = viewChild.required<ElementRef<HTMLElement>>('sentinel');
  private io?: IntersectionObserver;

  constructor() {
    this.more();
    this.live.arrived.pipe(takeUntilDestroyed()).subscribe((n) => {
      this.items.update((all) => [n, ...all.filter((x) => x.id !== n.id)]);
      this.markRead();
    });
    this.live.missed.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      this.io = new IntersectionObserver((e) => e[0].isIntersecting && this.more(), { rootMargin: '600px' });
      this.io.observe(this.sentinel().nativeElement);
      const onVisible = () => this.unseen && this.markRead();
      document.addEventListener('visibilitychange', onVisible);
      destroy.onDestroy(() => {
        this.io?.disconnect();
        document.removeEventListener('visibilitychange', onVisible);
      });
    });
  }

  private more(): void {
    if (this.loading() || this.done()) return;
    this.loading.set(true);
    const first = !this.cursor;
    this.sub = this.api.notifications(this.cursor).subscribe({
      next: (page) => {
        this.items.update((all) => append(all, page.items));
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
    if (this.loading() && !this.cursor) return; // the first page is still on its way
    this.api.notifications().subscribe({
      next: (page) => {
        const merged = mergeFresh(this.items(), page.items, !!page.nextCursor);
        if (!merged) {
          this.sub?.unsubscribe();
          this.loading.set(false);
          this.cursor = page.nextCursor;
        }
        if (!merged || !page.nextCursor) this.done.set(!page.nextCursor);
        this.items.set(merged ?? page.items);
        this.error.set('');
        this.markRead();
      },
      error: () => undefined,
    });
  }

  /** Saves everything as read, then turns the rows read, which the list animates. In a hidden tab, once it is seen. */
  private markRead(): void {
    this.unseen = document.hidden;
    if (this.unseen) return;
    this.live.markAllRead().subscribe({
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
