import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Community, SocialApi } from '@erkek/shared';

const POLL_MS = 30_000;

/** Whether the community is open to the user and what waits there: polled, and refreshed on tab focus. */
@Injectable({ providedIn: 'root' })
export class CommunityService {
  private readonly api = inject(SocialApi);
  readonly state = signal<Community | null>(null);
  readonly unlocked = computed(() => this.state()?.unlocked ?? false);
  /** Unread messages and friend requests to answer. */
  readonly waiting = computed(() => (this.state()?.unread ?? 0) + (this.state()?.requests ?? 0));
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Starts polling until the given scope (the app shell) is destroyed. */
  start(scope: DestroyRef): void {
    this.refresh();
    this.timer ??= setInterval(() => {
      if (!document.hidden) this.refresh();
    }, POLL_MS);
    const onFocus = () => this.refresh();
    window.addEventListener('focus', onFocus);
    scope.onDestroy(() => {
      window.removeEventListener('focus', onFocus);
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.state.set(null);
    });
  }

  refresh(): void {
    this.api.community().subscribe({ next: (c) => this.state.set(c), error: () => undefined });
  }
}
