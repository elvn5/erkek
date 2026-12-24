import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Notification } from '@erkek/shared';
import { vi } from 'vitest';
import { ellipsize, mergeFresh, wrapText } from './core/notifications';
import { UnreadService } from './core/unread.service';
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
    expect(mergeFresh(loaded, [note('9'), note('8')], true)).toBeNull();
  });
});

describe('notifications page', () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    class Observer {
      observe = () => undefined;
      unobserve = () => undefined;
      disconnect = () => undefined;
    }
    vi.stubGlobal('IntersectionObserver', Observer);
    vi.stubGlobal('ResizeObserver', Observer);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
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

  it('brings in new notifications while open', () => {
    const { fixture, labels } = open([note('1')]);
    read().flush(null);
    TestBed.inject(UnreadService).count.set(1);
    fixture.detectChanges();
    list().flush({ items: [note('2', false), note('1')], nextCursor: null });
    fixture.detectChanges();
    expect(labels()).toHaveLength(2);
    expect(labels()[0]).toContain('Unread. User 2');
    read().flush(null);
  });
});
