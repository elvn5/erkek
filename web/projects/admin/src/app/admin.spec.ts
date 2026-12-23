import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AUTH_STORAGE_KEY, AdminUser, AdminUserQuest, Post, provideErkekTheme } from '@erkek/shared';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { routes } from './app.routes';

const KEY = 'erkek.admin.auth';
const API = '/api/v1/admin';

const user = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'u1',
  email: 'dan@example.com',
  name: 'Dan',
  username: 'dan',
  bio: '',
  location: '',
  website: '',
  role: 'user',
  emailVerifiedAt: null,
  telegramChatId: null,
  telegramUsername: null,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  postsCount: 2,
  questsCompleted: 1,
  lastActiveAt: null,
  ...over,
});

const quest = (over: Partial<AdminUserQuest> = {}): AdminUserQuest => ({
  questId: 'q1',
  position: 1,
  title: 'First steps',
  target: 10,
  started: true,
  progress: 4,
  startedAt: '2026-12-01T10:00:00Z',
  completedAt: null,
  ...over,
});

const post = (over: Partial<Post> = {}): Post => ({
  id: 'p1',
  body: 'hello',
  title: '',
  subtitle: '',
  coverUrl: '',
  readingMinutes: 0,
  updatedAt: null,
  author: { id: 'u1', username: 'dan', name: 'Dan' },
  replyToId: null,
  replyToUsername: null,
  createdAt: '2026-12-01T10:00:00Z',
  replyCount: 0,
  repostCount: 0,
  likeCount: 0,
  viewCount: 0,
  liked: false,
  reposted: false,
  ...over,
});

describe('admin panel', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let confirm: Confirmation | undefined;

  beforeEach(async () => {
    const inAnHour = new Date(Date.now() + 3_600_000).toISOString();
    localStorage.setItem(
      KEY,
      JSON.stringify({
        accessToken: 'a',
        accessTokenExpiresAt: inAnHour,
        refreshToken: 'r',
        refreshTokenExpiresAt: inAnHour,
        user: user({ id: 'admin', role: 'admin', email: 'admin@example.com' }),
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideErkekTheme(),
        { provide: AUTH_STORAGE_KEY, useValue: KEY },
        MessageService,
        ConfirmationService,
      ],
    });
    confirm = undefined;
    TestBed.inject(ConfirmationService).requireConfirmation$.subscribe((c) => (confirm = c ?? undefined));
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const page = () => harness.routeNativeElement as HTMLElement;
  const text = () => page().textContent ?? '';
  const url = () => TestBed.inject(Router).url;

  /** Lets pending navigation, resources and rendering settle. */
  async function settle(): Promise<void> {
    await new Promise((r) => setTimeout(r));
    harness.detectChanges();
    await new Promise((r) => setTimeout(r));
    harness.detectChanges();
  }

  async function open(path: string): Promise<void> {
    await harness.navigateByUrl(path);
    await settle();
  }

  async function reply(req: TestRequest, body: unknown): Promise<void> {
    req.flush(body as object);
    await settle();
  }

  const expectUrl = (method: string, path: string) =>
    http.expectOne((r) => r.method === method && r.urlWithParams === API + path);

  function button(label: string): HTMLButtonElement {
    const found = [...page().querySelectorAll<HTMLButtonElement>('button, p-togglebutton')].find(
      (b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label,
    );
    if (!found) throw new Error(`no button "${label}"`);
    return found;
  }

  async function click(label: string): Promise<void> {
    button(label).click();
    await settle();
  }

  async function type(selector: string, value: string): Promise<void> {
    const el = page().querySelector<HTMLInputElement>(selector)!;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  }

  const usersPage = (items: AdminUser[], total = items.length) => ({ items, total, page: 1, limit: 20 });

  it('sends a signed-out visitor to the login page', async () => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(), provideErkekTheme()],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/users');
    expect(TestBed.inject(Router).url).toBe('/login?returnUrl=%2Fusers');
  });

  it('has only Dashboard, Users and Posts in the navigation, and shows real totals', async () => {
    await open('/');
    const totals = {
      users: 1234,
      verifiedUsers: 7,
      newUsers7Days: 3,
      activeUsers7Days: 2,
      stories: 5,
      shortPosts: 6,
      replies: 4,
      newPosts7Days: 8,
      likes: 9,
      questsCompleted: 1,
    };
    await reply(expectUrl('GET', '/dashboard'), {
      totals,
      daily: [
        { date: '2026-12-22', users: 1, posts: 0 },
        { date: '2026-12-23', users: 3, posts: 5 },
      ],
      quests: [{ id: 'q1', position: 1, title: 'First steps', started: 4, completed: 1 }],
    });
    expect([...page().querySelectorAll('nav a')].map((a) => a.textContent?.trim())).toEqual([
      'Dashboard',
      'Users',
      'Posts',
    ]);
    expect(text()).toContain('1,234');
    expect(text()).toContain('1 finished of 4 started');
    expect(page().querySelector('[aria-label="Dec 23: 5"]')).toBeTruthy();
  });

  it('shows a failed load and tries again', async () => {
    await open('/users');
    expect(page().querySelector('[aria-busy]')).toBeTruthy();
    expectUrl('GET', '/users?page=1&limit=20').flush(
      { error: 'database unavailable' },
      { status: 503, statusText: '' },
    );
    await settle();
    expect(text()).toContain('database unavailable');
    await click('Try again');
    await reply(expectUrl('GET', '/users?page=1&limit=20'), usersPage([]));
    expect(text()).toContain('There are no users yet.');
  });

  it('keeps search and page in the URL', async () => {
    await open('/users?page=2');
    await reply(expectUrl('GET', '/users?page=2&limit=20'), usersPage([user()], 21));
    await type('input[type=search]', 'dan');
    await new Promise((r) => setTimeout(r, 350));
    await settle();
    expect(url()).toBe('/users?q=dan');
    await reply(expectUrl('GET', '/users?page=1&limit=20&q=dan'), usersPage([]));
    expect(text()).toContain('No users match “dan”.');
  });

  it('deletes a user only after confirmation, and leaves an emptied last page', async () => {
    await open('/users?page=2');
    await reply(expectUrl('GET', '/users?page=2&limit=20'), usersPage([user()], 21));
    await click('Delete @dan');
    expect(confirm?.message).toContain('dan@example.com');
    http.expectNone((r) => r.method === 'DELETE');
    confirm!.accept!();
    await reply(expectUrl('DELETE', '/users/u1'), null);
    await reply(expectUrl('GET', '/users?page=2&limit=20'), usersPage([], 20));
    expect(url()).toBe('/users');
    await reply(expectUrl('GET', '/users?page=1&limit=20'), usersPage([user({ id: 'admin', username: 'boss' })]));
    expect(button('Delete @boss').disabled).toBe(true);
  });

  it('creates a user and opens their page', async () => {
    await open('/users/new');
    expect(button('Create user').disabled).toBe(true);
    await type('#email', 'new@example.com');
    await type('#password', 'password123');
    await click('Create user');
    const req = expectUrl('POST', '/users');
    expect(req.request.body).toEqual({ email: 'new@example.com', password: 'password123' });
    await reply(req, user({ id: 'u2' }));
    expect(url()).toBe('/users/u2');
    await reply(expectUrl('GET', '/users/u2'), user({ id: 'u2' }));
    await reply(expectUrl('GET', '/users/u2/progress'), []);
  });

  it('sends only the edited fields and shows the API error', async () => {
    await open('/users/u1');
    await reply(expectUrl('GET', '/users/u1'), user());
    await reply(expectUrl('GET', '/users/u1/progress'), []);
    expect(button('Save').disabled).toBe(true);
    await type('#username', 'taken');
    await click('Save');
    const req = expectUrl('PATCH', '/users/u1');
    expect(req.request.body).toEqual({ username: 'taken' });
    req.flush({ error: 'this username is taken' }, { status: 400, statusText: '' });
    await settle();
    expect(text()).toContain('this username is taken');
    await type('#username', 'dan2');
    await click('Save');
    await reply(expectUrl('PATCH', '/users/u1'), user({ username: 'dan2' }));
    expect(button('Save').disabled).toBe(true);
  });

  it('adds, edits and deletes quest progress', async () => {
    const second = quest({ questId: 'q2', position: 2, title: 'Second', target: 3, started: false, progress: 0 });
    await open('/users/u1');
    await reply(expectUrl('GET', '/users/u1'), user());
    await reply(expectUrl('GET', '/users/u1/progress'), [quest(), second]);
    expect(text()).toContain('4 of 10');
    expect(text()).not.toContain('Second');

    // The dialog is rendered in <body>, so drive the form through it.
    const submitDialog = async () => {
      document.querySelector('.p-dialog form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    };
    await click('Add progress');
    await submitDialog();
    const add = expectUrl('PUT', '/users/u1/progress/q2');
    expect(add.request.body).toEqual({ progress: 0 });
    await reply(add, [quest(), { ...second, started: true }]);
    expect(text()).toContain('0 of 3');
    expect(button('Add progress').disabled).toBe(true);

    await click('Edit progress on First steps');
    await submitDialog();
    await reply(expectUrl('PUT', '/users/u1/progress/q1'), [
      quest({ progress: 10, completedAt: '2026-12-02T10:00:00Z' }),
    ]);
    expect(text()).toContain('Finished');

    await click('Delete progress on First steps');
    http.expectNone((r) => r.method === 'DELETE');
    confirm!.accept!();
    await reply(expectUrl('DELETE', '/users/u1/progress/q1'), null);
    await reply(expectUrl('GET', '/users/u1/progress'), [quest({ started: false })]);
    expect(text()).toContain('This user has not started any quest.');
  });

  it('filters posts by kind and escapes their text in the confirmation', async () => {
    await open('/posts?kind=story&page=2');
    const title = '<img src=x> & co';
    await reply(expectUrl('GET', '/posts?page=2&limit=20&kind=story'), {
      items: [post({ title })],
      total: 21,
      page: 2,
      limit: 20,
    });
    expect(text()).toContain('Story');
    await click('Delete post');
    expect(confirm?.message).toContain('&lt;img src=x&gt; &amp; co');
  });

  it('edits a short post within the length limit', async () => {
    await open('/posts/p1');
    await reply(expectUrl('GET', '/posts/p1'), post());
    await type('#body', 'я'.repeat(281));
    expect(text()).toContain('281 / 280');
    expect(button('Save').disabled).toBe(true);
    await type('#body', ' fixed ');
    await click('Save');
    const req = expectUrl('PATCH', '/posts/p1');
    expect(req.request.body).toEqual({ body: 'fixed' });
    await reply(req, post({ body: 'fixed', updatedAt: '2026-12-02T10:00:00Z' }));
    expect(text()).toContain('edited');
  });

  it('does not publish a new post without an author', async () => {
    await open('/posts/new');
    await click('Short post');
    await type('#body', 'hello');
    expect(button('Publish').disabled).toBe(true);
  });
});
