import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthResponse, AuthService, LiveMessage, Notification } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { vi } from 'vitest';
import { append, ellipsize, mergeFresh, wrapText } from './core/notifications';
import { LiveNotifications } from './core/live-notifications.service';
import { Shell } from './layout/shell';
import { NotificationsPage } from './pages/notifications';

const note = (id: string, read = true): Notification => ({
  id,
  kind: 'follow',
  actor: { id: `u-${id}`, username: `user_${id}`, name: `User ${id}` },
  post: null,
  createdAt: new Date().toISOString(),
  read,
});
const ids = (list: Notification[] | null) => list?.map((n) => n.id);
const chars = (text: string) => [...text].length;

describe('notification helpers', () => {
  it('wraps and cuts text', () => {
    expect(wrapText('one two three four', 8, 2, chars)).toEqual(['one two', 'three f…']);
    expect(wrapText('short', 8, 2, chars)).toEqual(['short']);
    expect(wrapText('', 8, 2, chars)).toEqual([]);
    expect(ellipsize('abcdefghij', 5, chars)).toBe('abcd…');
  });

  it('merges a fresh first page', () => {
    const loaded = [note('3'), note('2'), note('1')];
    expect(ids(mergeFresh(loaded, [note('4'), note('3')], true))).toEqual(['4', '3', '2', '1']);
    expect(ids(mergeFresh(loaded, [note('4'), note('2')], false))).toEqual(['4', '2']);
    expect(ids(append(loaded, [note('1'), note('0')]))).toEqual(['3', '2', '1', '0']);
    expect(mergeFresh(loaded, [note('9'), note('8')], true)).toBeNull();
  });
});

function stubBrowser() {
  class Observer {
    observe = () => undefined;
    unobserve = () => undefined;
    disconnect = () => undefined;
  }
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('ResizeObserver', Observer);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
}

describe('notifications page', () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    stubBrowser();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    ctrl.verify();
  });

  const list = () => ctrl.expectOne((r) => r.url === '/api/v1/notifications');
  const read = () => ctrl.expectOne('/api/v1/notifications/read');

  function open(items: Notification[]) {
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();
    list().flush({ items, nextCursor: null });
    fixture.detectChanges();
    const labels = () =>
      [...fixture.nativeElement.querySelectorAll('a.row')].map((a: Element) => a.getAttribute('aria-label'));
    return { fixture, labels };
  }

  it('turns notifications read once the server has saved it', () => {
    const { fixture, labels } = open([note('2', false), note('1')]);
    expect(labels()).toEqual(['Unread. User 2 followed you. now', 'User 1 followed you. now']);
    read().flush(null);
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(labels()[0]).toBe('User 2 followed you. now');
  });

  it('keeps them unread when saving fails', () => {
    const { fixture, labels } = open([note('1', false)]);
    read().flush(null, { status: 500, statusText: 'Error' });
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(labels()[0]).toContain('Unread');
  });

  it('shows one list, without tabs', () => {
    const { fixture } = open([]);
    read().flush(null);
    expect(fixture.nativeElement.querySelector('[role=tab]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Nothing to see here');
  });

  it('puts a notification received live on top and reads it', () => {
    const { fixture, labels } = open([note('1')]);
    read().flush(null);
    const live = TestBed.inject(LiveNotifications);
    live.count.set(1);
    live.arrived.next(note('2', false));
    fixture.detectChanges();
    expect(labels()).toEqual(['Unread. User 2 followed you. now', 'User 1 followed you. now']);
    read().flush(null);
    expect(live.count()).toBe(0);
  });

  it('loads what was missed while disconnected', () => {
    const { fixture, labels } = open([note('1')]);
    read().flush(null);
    TestBed.inject(LiveNotifications).missed.next();
    list().flush({ items: [note('2', false), note('1')], nextCursor: null });
    fixture.detectChanges();
    expect(labels()).toHaveLength(2);
    expect(labels()[0]).toContain('Unread. User 2');
    read().flush(null);
  });

  it('leaves them unread while the tab is hidden', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    open([note('1', false)]);
    ctrl.expectNone('/api/v1/notifications/read');
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    read().flush(null);
  });
});

describe('live notifications', () => {
  class FakeSocket {
    static all: FakeSocket[] = [];
    static last = () => FakeSocket.all.at(-1)!;
    sent: string[] = [];
    closed = false;
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: ((e: { code: number }) => void) | null = null;
    constructor(readonly url: URL) {
      FakeSocket.all.push(this);
    }
    send(data: string) {
      this.sent.push(data);
    }
    close() {
      this.closed = true;
    }
    receive(message: LiveMessage) {
      this.onmessage?.({ data: JSON.stringify(message) });
    }
  }

  let ctrl: HttpTestingController;
  const session = (accessToken: string): AuthResponse => ({
    accessToken,
    accessTokenExpiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
    refreshToken: `refresh-${accessToken}`,
    refreshTokenExpiresAt: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
    user: { id: 'me', username: 'me', name: 'Me' } as AuthResponse['user'],
  });

  beforeEach(() => {
    stubBrowser();
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.useFakeTimers();
    FakeSocket.all = [];
    localStorage.setItem('erkek.auth', JSON.stringify(session('token-1')));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService],
    });
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows a dot on the bell while something is unread, until sign-out', () => {
    const fixture = TestBed.createComponent(Shell);
    const dot = () => {
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('a[href="/notifications"] .topbar-dot');
    };
    expect(dot()).toBeNull();
    const socket = FakeSocket.last();
    expect(socket.url.href).toBe(`ws://${location.host}/api/v1/notifications/live`);
    socket.onopen?.();
    expect(socket.sent).toEqual(['{"token":"token-1"}']);

    socket.receive({ type: 'ready', unread: 0 });
    expect(dot()).toBeNull();
    socket.receive({ type: 'notification', unread: 1, notification: note('1', false) });
    expect(dot()).not.toBeNull();
    socket.receive({ type: 'unread', unread: 0 }); // read on another device
    expect(dot()).toBeNull();

    socket.receive({ type: 'unread', unread: 3 });
    TestBed.inject(AuthService).clear();
    expect(dot()).toBeNull();
    expect(socket.closed).toBe(true);
    vi.advanceTimersByTime(10 * 60_000);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it('reconnects with growing delays and asks to load what was missed', () => {
    const live = TestBed.inject(LiveNotifications);
    const missed = vi.fn();
    live.missed.subscribe(missed);
    const disconnect = live.connect();
    FakeSocket.last().receive({ type: 'ready', unread: 0 });
    expect(missed).not.toHaveBeenCalled();

    FakeSocket.last().onclose?.({ code: 1001 });
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(2);
    FakeSocket.last().onclose?.({ code: 1006 });
    vi.advanceTimersByTime(900);
    expect(FakeSocket.all).toHaveLength(2);
    vi.advanceTimersByTime(1100);
    expect(FakeSocket.all).toHaveLength(3);
    FakeSocket.last().receive({ type: 'ready', unread: 0 });
    expect(missed).toHaveBeenCalledTimes(1);

    // Silence: the connection is dead, although nobody closed it.
    vi.advanceTimersByTime(70_000);
    FakeSocket.last().receive({ type: 'ping' });
    vi.advanceTimersByTime(70_000);
    expect(FakeSocket.all).toHaveLength(3);
    vi.advanceTimersByTime(6_000);
    expect(FakeSocket.all[2].closed).toBe(true);
    expect(FakeSocket.all).toHaveLength(4);
    disconnect();
  });

  it('reconnects at once when the network is back', () => {
    const disconnect = TestBed.inject(LiveNotifications).connect();
    window.dispatchEvent(new Event('focus'));
    expect(FakeSocket.all).toHaveLength(1); // still connecting
    FakeSocket.last().onclose?.({ code: 1006 });
    window.dispatchEvent(new Event('online'));
    expect(FakeSocket.all).toHaveLength(2);
    disconnect();
    window.dispatchEvent(new Event('online'));
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('loads the count over HTTP when sockets do not get through', () => {
    const live = TestBed.inject(LiveNotifications);
    const disconnect = live.connect();
    for (const ms of [1000, 2000, 0]) {
      FakeSocket.last().onclose?.({ code: 1006 });
      vi.advanceTimersByTime(ms);
    }
    ctrl.expectOne('/api/v1/notifications/unread-count').flush({ count: 2 });
    expect(live.count()).toBe(2);
    disconnect();
  });

  it('renews a rejected token', async () => {
    const disconnect = TestBed.inject(LiveNotifications).connect();
    FakeSocket.last().onclose?.({ code: 4401 });
    await vi.advanceTimersByTimeAsync(1000);
    ctrl.expectOne('/api/v1/auth/refresh').flush(session('token-2'));
    await vi.advanceTimersByTimeAsync(0);
    FakeSocket.last().onopen?.();
    expect(FakeSocket.last().sent).toEqual(['{"token":"token-2"}']);
    disconnect();
  });
});
