import { Injectable, inject, signal } from '@angular/core';
import { API_BASE, AuthService, LiveMessage, Notification, SocialApi } from '@erkek/shared';
import { Observable, Subject, Subscription, of, tap } from 'rxjs';

/** The API's close code for a rejected token or a session that was signed out. */
const UNAUTHORIZED = 4401;
/** The server speaks at least every 30 seconds: after this much silence the connection is dead. */
const SILENCE_MS = 75_000;
const RETRY_MIN_MS = 1_000;
const RETRY_MAX_MS = 60_000;

/**
 * New notifications and the unread count, pushed by the API over a WebSocket while the user is signed in.
 * A lost connection is re-established with growing delays, at once when the network or the tab comes back;
 * where WebSockets do not get through at all, the count is still loaded with every attempt.
 */
@Injectable({ providedIn: 'root' })
export class LiveNotifications {
  private readonly api = inject(SocialApi);
  private readonly auth = inject(AuthService);
  private readonly base = inject(API_BASE);

  /** Unread notifications, for the dot on the bell. */
  readonly count = signal(0);
  /** A notification that has just been received. */
  readonly arrived = new Subject<Notification>();
  /** Some may have been missed: load the list again. */
  readonly missed = new Subject<void>();

  private socket: WebSocket | null = null;
  private opening?: Subscription;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private silenceTimer?: ReturnType<typeof setTimeout>;
  private heardAt = 0;
  private failures = 0;
  private wasReady = false;
  private rejectedToken = '';

  /** Stays connected until the returned function is called. */
  connect(): () => void {
    const wake = () => {
      if (document.visibilityState === 'hidden') return;
      // A computer that slept may hold a dead socket that has not noticed yet.
      if (this.socket && Date.now() - this.heardAt < SILENCE_MS) return;
      this.failures = 0;
      this.open();
    };
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    this.failures = 0;
    this.wasReady = false;
    this.rejectedToken = '';
    this.open();
    return () => {
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
      this.drop();
      this.count.set(0);
    };
  }

  /** Clears the dot at once; subscribe to save it and learn when the server has. */
  markAllRead(): Observable<void> {
    const before = this.count();
    this.count.set(0);
    return this.api.markNotificationsRead().pipe(tap({ error: () => this.count.update((now) => now || before) }));
  }

  private open(): void {
    this.drop();
    this.heardAt = Date.now();
    const token = this.auth.token() ?? '';
    // Another request may have renewed a rejected token by now.
    const rejected = token === this.rejectedToken;
    const token$ = this.auth.accessTokenFresh() && !rejected ? of(token) : this.auth.refresh(rejected);
    this.opening = token$.subscribe({
      next: (token) => this.start(token),
      error: () => this.retry(),
    });
  }

  private start(token: string): void {
    const url = new URL(`${this.base}/notifications/live`, location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    const socket = new WebSocket(url);
    this.socket = socket;
    this.listen();
    socket.onopen = () => socket.send(JSON.stringify({ token }));
    socket.onmessage = (e: MessageEvent<string>) => {
      this.listen();
      this.receive(JSON.parse(e.data) as LiveMessage);
    };
    socket.onclose = (e) => {
      if (e.code === UNAUTHORIZED) this.rejectedToken = token;
      this.retry();
    };
  }

  private receive(message: LiveMessage): void {
    if (message.unread !== undefined) this.count.set(message.unread);
    if (message.type === 'notification' && message.notification) this.arrived.next(message.notification);
    if (message.type === 'ready') {
      this.failures = 0;
      if (this.wasReady || this.count() > 0) this.missed.next();
      this.wasReady = true;
    }
  }

  /** Waits for the next message, but not forever. */
  private listen(): void {
    this.heardAt = Date.now();
    clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => this.retry(), SILENCE_MS);
  }

  private retry(): void {
    this.drop();
    const delay = Math.min(RETRY_MIN_MS * 2 ** this.failures++, RETRY_MAX_MS);
    // Spread out, so that clients do not all come back at once after a restart.
    this.retryTimer = setTimeout(() => this.open(), delay * (0.5 + Math.random() / 2));
    if (this.failures > 2) this.poll();
  }

  private poll(): void {
    this.api.unreadCount().subscribe({
      next: ({ count }) => {
        if (this.socket || !this.auth.isLoggedIn()) return;
        const more = count > this.count();
        this.count.set(count);
        if (more) this.missed.next();
      },
      error: () => undefined,
    });
  }

  private drop(): void {
    this.opening?.unsubscribe();
    clearTimeout(this.retryTimer);
    clearTimeout(this.silenceTimer);
    const socket = this.socket;
    this.socket = null;
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
  }
}
