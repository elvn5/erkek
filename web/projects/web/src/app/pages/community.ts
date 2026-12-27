import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Friends, Message, Person, SocialApi, UserRef, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Observable, Subscription } from 'rxjs';
import { CommunityService } from '../core/community.service';
import { displayName, relativeTime } from '../core/format';
import { COMMUNITY_MESSAGES } from '../core/i18n/community-messages';
import { TPipe, TryTPipe, addMessages, t, tryT } from '../core/i18n/i18n';
import { Avatar } from '../ui/avatar';
import { PageHeader } from '../ui/page-header';

addMessages(COMMUNITY_MESSAGES);

const SEARCH_DELAY_MS = 300;

/** The community: chats with friends and the people to befriend. Closed until three quests are finished. */
@Component({
  selector: 'app-community',
  imports: [RouterLink, Avatar, PageHeader, ProgressSpinner, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header tone="community" [title]="'Community' | t">
      @if (community.unlocked()) {
        <nav class="tabs" role="tablist">
          <a role="tab" routerLink="/community" [class.active]="tab() === 'chats'"
            ><span>{{ 'Chats' | t }}</span></a
          >
          <a role="tab" routerLink="/community/people" [class.active]="tab() === 'people'"
            ><span>{{ 'People' | t }}</span></a
          >
        </nav>
      }
    </app-page-header>

    @if (community.state(); as c) {
      @if (!c.unlocked) {
        <section class="locked">
          <i class="pi pi-lock" aria-hidden="true"></i>
          <h2>{{ 'The community is closed for now' | t }}</h2>
          <p>{{ 'Finish three quests to chat and make friends with others who have done the same.' | t }}</p>
          <div
            class="locked-bar"
            role="progressbar"
            [attr.aria-label]="'Quests finished' | t"
            [attr.aria-valuenow]="c.questsCompleted"
            aria-valuemin="0"
            [attr.aria-valuemax]="c.questsRequired"
          >
            <div [style.width.%]="(c.questsCompleted / c.questsRequired) * 100"></div>
          </div>
          <div class="locked-count">{{ 'Quests finished' | t }}: {{ c.questsCompleted }} / {{ c.questsRequired }}</div>
          <a class="pill-btn pill-inverse" routerLink="/quests">{{ 'Go to the quests' | t }}</a>
        </section>
      } @else if (tab() === 'chats') {
        @if (friends(); as f) {
          @if (f.incoming.length) {
            <h3>{{ 'Friend requests' | t }}</h3>
            @for (u of f.incoming; track u.id) {
              <div class="person">
                <app-avatar [user]="u" />
                <div class="grow">
                  <a class="post-name" [routerLink]="['/', u.username]">{{ name(u) }}</a>
                  <div class="post-handle">&#64;{{ u.username }}</div>
                </div>
                <button type="button" class="pill-btn pill-inverse" [disabled]="busy()" (click)="befriend(u)">
                  {{ 'Accept' | t }}
                </button>
                <button type="button" class="pill-btn pill-outline" [disabled]="busy()" (click)="unfriend(u)">
                  {{ 'Decline' | t }}
                </button>
              </div>
            }
          }
          @if (f.friends.length) {
            @if (f.incoming.length) {
              <h3>{{ 'Friends' | t }}</h3>
            }
            @for (u of f.friends; track u.id) {
              <a class="person chat" [class.unread]="u.unread > 0" [routerLink]="['/community/chat', u.username]">
                <app-avatar [user]="u" [link]="false" />
                <div class="grow">
                  <div class="post-head">
                    <span class="post-name">{{ name(u) }}</span> <span class="post-handle">&#64;{{ u.username }}</span>
                  </div>
                  <div class="ellipsis last">{{ preview(u.lastMessage) }}</div>
                </div>
                <div class="side">
                  @if (u.lastMessage; as m) {
                    <time [attr.datetime]="m.createdAt">{{ time(m.createdAt) }}</time>
                  }
                  @if (u.unread) {
                    <span class="count">{{ u.unread > 99 ? '99+' : u.unread }}</span>
                  }
                </div>
              </a>
            }
          } @else {
            <div class="empty">
              <h2>{{ 'No friends yet' | t }}</h2>
              <p>{{ 'Find people who have finished three quests too and ask them to be friends.' | t }}</p>
              <a class="pill-btn pill-inverse find" routerLink="/community/people">{{ 'Find people' | t }}</a>
            </div>
          }
          @if (f.outgoing.length) {
            <h3>{{ 'Requests you sent' | t }}</h3>
            @for (u of f.outgoing; track u.id) {
              <div class="person">
                <app-avatar [user]="u" />
                <div class="grow">
                  <a class="post-name" [routerLink]="['/', u.username]">{{ name(u) }}</a>
                  <div class="post-handle">&#64;{{ u.username }}</div>
                </div>
                <button type="button" class="pill-btn pill-outline" [disabled]="busy()" (click)="unfriend(u)">
                  {{ 'Take back' | t }}
                </button>
              </div>
            }
          }
        }
      } @else {
        <div class="search-row">
          <div class="search">
            <i class="pi pi-search" aria-hidden="true"></i>
            <input
              type="search"
              maxlength="50"
              [placeholder]="'Search by name' | t"
              [attr.aria-label]="'Search by name' | t"
              (input)="search($any($event.target).value)"
            />
          </div>
        </div>
        @for (p of people(); track p.id) {
          <div class="person">
            <app-avatar [user]="p" />
            <div class="grow">
              <a class="post-name" [routerLink]="['/', p.username]">{{ name(p) }}</a>
              <div class="post-handle">&#64;{{ p.username }}</div>
              @if (p.bio) {
                <div class="user-cell-bio">{{ p.bio }}</div>
              }
            </div>
            @switch (p.friendship) {
              @case ('friends') {
                <a class="pill-btn pill-outline" [routerLink]="['/community/chat', p.username]">{{ 'Message' | t }}</a>
              }
              @case ('outgoing') {
                <button type="button" class="pill-btn pill-outline" [disabled]="busy()" (click)="unfriend(p)">
                  {{ 'Take back' | t }}
                </button>
              }
              @default {
                <button type="button" class="pill-btn pill-inverse" [disabled]="busy()" (click)="befriend(p)">
                  {{ (p.friendship === 'incoming' ? 'Accept' : 'Add friend') | t }}
                </button>
              }
            }
          </div>
        } @empty {
          @if (!loading() && !error()) {
            <div class="empty">
              <h2>{{ (query() ? 'Nobody found' : 'Nobody here yet') | t }}</h2>
              @if (!query()) {
                <p>{{ 'Those who finish three quests will show up here.' | t }}</p>
              }
            </div>
          }
        }
        @if (cursor() && !loading()) {
          <button type="button" class="link-btn more" (click)="more()">{{ 'More' | t }}</button>
        }
        @if (blocked().length) {
          <h3>{{ 'Blocked' | t }}</h3>
          @for (u of blocked(); track u.id) {
            <div class="person">
              <app-avatar [user]="u" />
              <div class="grow">
                <span class="post-name">{{ name(u) }}</span>
                <div class="post-handle">&#64;{{ u.username }}</div>
              </div>
              <button type="button" class="pill-btn pill-outline" [disabled]="busy()" (click)="unblock(u)">
                {{ 'Unblock' | t }}
              </button>
            </div>
          }
        }
      }
    }
    @if (error()) {
      <p class="feed-message">{{ error() | tryT }}</p>
    } @else if (loading()) {
      <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
    }
  `,
  styles: `
    h3 {
      margin: 0;
      padding: 20px 16px 4px;
      color: var(--x-muted);
      font-size: 14px;
      font-weight: 700;
    }
    .person {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      color: var(--x-text);
      text-decoration: none;
    }
    .grow {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .pill-btn {
      flex-shrink: 0;
    }
    .chat:hover {
      background: var(--x-hover);
    }
    .last {
      color: var(--x-muted);
    }
    .unread .last {
      color: var(--x-text);
      font-weight: 700;
    }
    .side {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
      align-self: flex-start;
      color: var(--x-muted);
      font-size: 13px;
    }
    .count {
      min-width: 20px;
      padding: 0 6px;
      border-radius: 9999px;
      background: var(--x-accent);
      color: var(--x-on-accent);
      font-size: 12px;
      font-weight: 700;
      line-height: 20px;
      text-align: center;
    }
    .search-row {
      padding: 6px 16px 0;
    }
    .find {
      margin-top: 20px;
    }
    .more {
      display: block;
      margin: 12px auto;
    }
    .locked {
      display: flex;
      flex-direction: column;
      align-items: center;
      max-width: 400px;
      margin: 48px auto;
      padding: 0 24px;
      text-align: center;
    }
    .locked .pi-lock {
      color: var(--x-muted);
      font-size: 36px;
    }
    .locked h2 {
      margin: 16px 0 8px;
      font-size: 24px;
      font-weight: 800;
    }
    .locked p {
      margin: 0;
      color: var(--x-muted);
    }
    .locked-bar {
      width: 100%;
      height: 8px;
      margin-top: 24px;
      border-radius: 9999px;
      background: var(--x-border-strong);
      overflow: hidden;
    }
    .locked-bar div {
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
    }
    .locked-count {
      margin: 8px 0 24px;
      font-size: 14px;
      font-weight: 700;
    }
  `,
})
export class CommunityPage {
  protected readonly community = inject(CommunityService);
  private readonly api = inject(SocialApi);
  private readonly toast = inject(MessageService);

  /** Route data. */
  readonly tab = input<'chats' | 'people'>('chats');

  protected readonly friends = signal<Friends | null>(null);
  protected readonly people = signal<Person[]>([]);
  protected readonly blocked = signal<UserRef[]>([]);
  protected readonly cursor = signal<string | null>(null);
  protected readonly query = signal('');
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected name = displayName;
  protected time = relativeTime;
  private request?: Subscription;
  private searchTimer?: ReturnType<typeof setTimeout>;
  /** What to load anew when the polled state changes. */
  private readonly news = computed(() => {
    const c = this.community.state();
    return c ? `${c.unlocked} ${c.requests} ${c.unread}` : '';
  });

  constructor() {
    this.community.refresh();
    effect((onCleanup) => {
      const tab = this.tab();
      if (!this.news()) return;
      untracked(() => {
        if (!this.community.unlocked()) this.loading.set(false);
        else if (tab === 'chats') this.loadFriends();
        else this.loadPeople();
      });
      onCleanup(() => clearTimeout(this.searchTimer));
    });
  }

  private loadFriends(): void {
    this.fetch(this.api.friends(), (f) => this.friends.set(f));
  }

  private loadPeople(): void {
    this.fetch(this.api.people(this.query()), (page) => {
      this.people.set(page.items);
      this.cursor.set(page.nextCursor);
    });
    this.api.blocked().subscribe({ next: (b) => this.blocked.set(b), error: () => undefined });
  }

  protected more(): void {
    this.fetch(this.api.people(this.query(), this.cursor()), (page) => {
      this.people.update((all) => [...all, ...page.items]);
      this.cursor.set(page.nextCursor);
    });
  }

  protected search(text: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.query.set(text.trim());
      this.loadPeople();
    }, SEARCH_DELAY_MS);
  }

  /** The latest request wins: a slow answer to an earlier search never replaces a newer one. */
  private fetch<T>(request: Observable<T>, use: (value: T) => void): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.request = request.subscribe({
      next: (value) => {
        use(value);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiError(err));
      },
    });
  }

  protected befriend(u: UserRef): void {
    this.act(this.api.befriend(u.username), (p) => this.setFriendship(u.id, p.friendship));
  }

  protected unfriend(u: UserRef): void {
    this.act(this.api.unfriend(u.username), () => this.setFriendship(u.id, 'none'));
  }

  protected unblock(u: UserRef): void {
    this.act(this.api.unblock(u.username), () => this.loadPeople());
  }

  private setFriendship(id: string, friendship: Person['friendship']): void {
    this.people.update((all) => all.map((p) => (p.id === id ? { ...p, friendship } : p)));
    if (this.tab() === 'chats') this.loadFriends();
  }

  private act<T>(request: Observable<T>, then: (value: T) => void): void {
    this.busy.set(true);
    request.subscribe({
      next: (value) => {
        this.busy.set(false);
        then(value);
        this.community.refresh();
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
      },
    });
  }

  protected preview(m: Message | null): string {
    if (!m) return t('Say hello');
    return m.mine ? t('You: {text}', { text: m.body }) : m.body;
  }
}
