import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Community, Friends, Message } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { vi } from 'vitest';
import { withEarlier, withNewest } from './core/community';
import { setLang } from './core/i18n/i18n';
import { ChatPage } from './pages/chat';
import { CommunityPage } from './pages/community';

const state = (patch: Partial<Community> = {}): Community => ({
  questsCompleted: 3,
  questsRequired: 3,
  unlocked: true,
  requests: 0,
  unread: 0,
  ...patch,
});
const message = (n: number, patch: Partial<Message> = {}): Message => ({
  id: `m${n}`,
  body: `text ${n}`,
  mine: false,
  read: true,
  createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString(),
  ...patch,
});
const ids = (list: Message[]) => list.map((m) => m.id);
const user = (username: string) => ({ id: `id-${username}`, username, name: '' });

describe('chat messages', () => {
  it('shows pages oldest first, without repeats, and learns what was read', () => {
    let chat = withNewest(null, [message(3), message(2, { mine: true, read: false })], 'c');
    expect(ids(chat.messages)).toEqual(['m2', 'm3']);
    chat = withNewest(chat, [message(4), message(3), message(2, { mine: true })], 'c2');
    expect(ids(chat.messages)).toEqual(['m2', 'm3', 'm4']);
    expect(chat.messages[0].read).toBe(true);
    expect(chat.earlier).toBe('c');
    chat = withEarlier(chat, [message(1)], null);
    expect(ids(chat.messages)).toEqual(['m1', 'm2', 'm3', 'm4']);
    expect(chat.earlier).toBeNull();
  });

  it('starts over rather than leave a gap', () => {
    const chat = withNewest({ messages: [message(1)], earlier: null }, [message(9), message(8)], 'c');
    expect(ids(chat.messages)).toEqual(['m8', 'm9']);
    expect(chat.earlier).toBe('c');
  });
});

describe('community', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    setLang('en');
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('stays closed until three quests are finished', async () => {
    const fixture = TestBed.createComponent(CommunityPage);
    fixture.detectChanges();
    http.expectOne('/api/v1/me/community').flush(state({ questsCompleted: 2, unlocked: false }));
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('2 / 3');
    expect(el.querySelector('a[href="/quests"]')).toBeTruthy();
    expect(el.querySelector('.tabs')).toBeNull();
  });

  it('lists requests and friends, and accepts a request', async () => {
    const fixture = TestBed.createComponent(CommunityPage);
    fixture.detectChanges();
    http.expectOne('/api/v1/me/community').flush(state({ requests: 1, unread: 2 }));
    fixture.detectChanges();
    const before: Friends = {
      friends: [{ ...user('bob'), lastMessage: message(1, { body: 'hey' }), unread: 2 }],
      incoming: [user('carol')],
      outgoing: [],
    };
    http.expectOne('/api/v1/community/friends').flush(before);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('a[href="/community/chat/bob"]')!.textContent).toContain('hey');
    expect(el.querySelector('.count')!.textContent).toBe('2');

    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Accept')!.click();
    const accept = http.expectOne('/api/v1/community/friends/carol');
    expect(accept.request.method).toBe('PUT');
    accept.flush({ ...user('carol'), bio: '', friendship: 'friends' });
    http.expectOne('/api/v1/community/friends').flush({
      friends: [...before.friends, { ...user('carol'), lastMessage: null, unread: 0 }],
      incoming: [],
      outgoing: [],
    });
    http.expectOne('/api/v1/me/community').flush(state({ requests: 1, unread: 2 }));
    await fixture.whenStable();
    expect(el.querySelector('a[href="/community/chat/carol"]')!.textContent).toContain('Say hello');
    expect(el.textContent).not.toContain('Accept');
  });

  function openChat() {
    const fixture = TestBed.createComponent(ChatPage);
    fixture.componentRef.setInput('username', 'bob');
    fixture.detectChanges();
    return fixture;
  }
  const MESSAGES = '/api/v1/community/chats/bob/messages';
  const page = () => http.expectOne((r) => r.method === 'GET' && r.url === MESSAGES);

  it('marks what it shows as read, and repeats a failed message under the same id', async () => {
    const fixture = openChat();
    page().flush({ items: [message(1, { read: false })], nextCursor: null });
    http.expectOne('/api/v1/community/chats/bob/read').flush(null);
    http.expectOne('/api/v1/me/community').flush(state());
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector('textarea')!;
    input.value = ' hello ';
    input.dispatchEvent(new Event('input'));
    const enter = () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    enter();
    enter(); // while the first is on its way
    const put = () => http.expectOne((r) => r.method === 'PUT');
    const first = put();
    expect(first.request.body).toEqual({ body: 'hello' });
    first.flush({ error: 'internal error' }, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(input.value).toBe(' hello ');
    enter();
    const second = put();
    expect(second.request.url).toBe(first.request.url);
    second.flush(message(2, { mine: true, read: false, body: 'hello' }));
    await fixture.whenStable();
    expect([...el.querySelectorAll('.bubble')].map((b) => b.textContent)).toEqual(['text 1', 'hello']);
    expect(input.value).toBe('');
    fixture.destroy();
  });

  it('fetches new messages by itself, until the friendship ends', () => {
    vi.useFakeTimers();
    try {
      const fixture = openChat();
      page().flush({ items: [], nextCursor: null });
      vi.advanceTimersByTime(3000);
      page().flush({ items: [message(1)], nextCursor: null });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.bubble').textContent).toBe('text 1');
      vi.advanceTimersByTime(3000);
      page().flush({ error: 'forbidden' }, { status: 403, statusText: 'x' });
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('You can only write to friends');
      vi.advanceTimersByTime(9000);
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
