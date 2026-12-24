import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { SocialApi } from '@erkek/shared';
import { Observable } from 'rxjs';

const POLL_MS = 60_000;

/** Unread notification count for the sidebar badge: polled every minute and on tab focus. */
@Injectable({ providedIn: 'root' })
export class UnreadService {
  private readonly api = inject(SocialApi);
  readonly count = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Starts polling until the given scope (the app shell) is destroyed. */
  start(scope: DestroyRef): void {
    this.refresh();
    this.timer ??= setInterval(() => this.refresh(), POLL_MS);
    const onFocus = () => this.refresh();
    window.addEventListener('focus', onFocus);
    scope.onDestroy(() => {
      window.removeEventListener('focus', onFocus);
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
    });
  }

  refresh(): void {
    this.api.unreadCount().subscribe({ next: (r) => this.count.set(r.count), error: () => undefined });
  }

  /** Clears the badge at once; subscribe to save it and learn when the server has. */
  markAllRead(): Observable<void> {
    this.count.set(0);
    return this.api.markNotificationsRead();
  }
}
