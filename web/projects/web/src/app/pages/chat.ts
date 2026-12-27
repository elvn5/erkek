import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SocialApi, apiError } from '@erkek/shared';
import { MenuItem, MessageService } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Observable, Subscription } from 'rxjs';
import { Chat, withEarlier, withNewest } from '../core/community';
import { CommunityService } from '../core/community.service';
import { fullTime } from '../core/format';
import { COMMUNITY_MESSAGES } from '../core/i18n/community-messages';
import { TPipe, TryTPipe, addMessages, t, tryT } from '../core/i18n/i18n';
import { reportUser } from '../core/report';
import { PageHeader } from '../ui/page-header';

addMessages(COMMUNITY_MESSAGES);

const POLL_MS = 3_000;
/** This close to the end, the chat follows new messages. */
const NEAR_END_PX = 120;

/** A chat with a friend. New messages are fetched every few seconds while the tab is visible. */
@Component({
  selector: 'app-chat',
  imports: [RouterLink, Menu, PageHeader, ProgressSpinner, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header tone="community" [back]="true" [title]="'@' + username()">
      <button actions type="button" class="icon-btn" [attr.aria-label]="'More' | t" (click)="menu.toggle($event)">
        <i class="pi pi-ellipsis-h"></i>
      </button>
      <p-menu #menu [model]="menuItems()" [popup]="true" appendTo="body" />
    </app-page-header>

    @if (closed()) {
      <div class="empty">
        <h2>{{ 'You can only write to friends' | t }}</h2>
        <p>
          <a routerLink="/community/people">{{ 'Find people' | t }}</a>
        </p>
      </div>
    } @else {
      <div #list class="messages" role="log" tabindex="0" [attr.aria-label]="'Chats' | t">
        @if (chat(); as c) {
          @if (c.earlier) {
            <button type="button" class="link-btn earlier" [disabled]="loadingEarlier()" (click)="loadEarlier()">
              {{ 'Earlier messages' | t }}
            </button>
          }
          @for (m of c.messages; track m.id) {
            <div class="message" [class.mine]="m.mine">
              <div class="bubble">{{ m.body }}</div>
              <div class="meta">
                <time [attr.datetime]="m.createdAt">{{ time(m.createdAt) }}</time>
                @if (m.id === lastRead()) {
                  · {{ 'Read' | t }}
                }
              </div>
            </div>
          } @empty {
            <p class="feed-message">{{ 'No messages yet' | t }}</p>
          }
        } @else if (error()) {
          <p class="feed-message">{{ error() | tryT }}</p>
        } @else {
          <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
        }
      </div>
      <form class="write" (submit)="$event.preventDefault(); send()">
        <textarea
          rows="1"
          maxlength="2000"
          [value]="draft()"
          [placeholder]="'Write a message' | t"
          [attr.aria-label]="'Write a message' | t"
          (input)="draft.set($any($event.target).value)"
          (keydown.enter)="onEnter($any($event))"
        ></textarea>
        <button
          type="submit"
          class="icon-btn send"
          [disabled]="!chat() || sending() || !draft().trim()"
          [attr.aria-label]="'Send' | t"
        >
          <i class="pi pi-send"></i>
        </button>
      </form>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: calc(100dvh - var(--topbar-h) - 2rem);
      min-height: 320px;
    }
    .messages {
      flex: 1;
      min-height: 0;
      padding: 16px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    .earlier {
      display: block;
      margin: 0 auto 12px;
    }
    .message {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin-bottom: 10px;
    }
    .mine {
      align-items: flex-end;
    }
    .bubble {
      max-width: 80%;
      padding: 8px 14px;
      border-radius: 18px;
      background: var(--x-input);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .mine .bubble {
      background: var(--x-accent);
      color: var(--x-on-accent);
    }
    .meta {
      margin: 2px 6px 0;
      color: var(--x-muted);
      font-size: 12px;
    }
    .write {
      display: flex;
      align-items: flex-end;
      gap: 8px;
      padding: 10px 16px;
      border-top: 1px solid var(--x-border);
    }
    textarea {
      flex: 1;
      min-width: 0;
      min-height: 42px;
      max-height: 160px;
      padding: 10px 16px;
      border: 1px solid transparent;
      border-radius: 20px;
      background: var(--x-input);
      color: var(--x-text);
      font: inherit;
      resize: none;
      field-sizing: content;
    }
    textarea:focus {
      border-color: var(--x-accent);
      outline: 0;
    }
    .send {
      width: 42px;
      height: 42px;
      color: var(--x-accent);
    }
    .send:disabled {
      opacity: 0.4;
    }
  `,
})
export class ChatPage {
  private readonly api = inject(SocialApi);
  private readonly community = inject(CommunityService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly injector = inject(Injector);

  /** Route param. */
  readonly username = input.required<string>();

  protected readonly chat = signal<Chat | null>(null);
  protected readonly closed = signal(false);
  protected readonly error = signal('');
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly loadingEarlier = signal(false);
  protected time = fullTime;
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  /** Requests of the open chat; dropped with it. */
  private requests = new Subscription();
  private polling = false;
  /** The message being sent keeps its id until it arrives, so a retry can't repeat it. */
  private outgoing: { id: string; body: string } | null = null;

  /** The last message of mine that was read; only that one says so. */
  protected readonly lastRead = computed(
    () =>
      this.chat()
        ?.messages.filter((m) => m.mine && m.read)
        .at(-1)?.id,
  );

  protected readonly menuItems = computed<MenuItem[]>(() => {
    const name = this.username();
    return [
      { label: t('Open profile'), icon: 'pi pi-user', routerLink: ['/', name] },
      { label: t('Report @{name}', { name }), icon: 'pi pi-flag', command: () => reportUser(name) },
      { label: t('Remove from friends'), icon: 'pi pi-user-minus', command: () => this.unfriend(name) },
      { label: t('Block'), icon: 'pi pi-ban', command: () => this.block(name) },
    ];
  });

  constructor() {
    effect((onCleanup) => {
      this.username();
      untracked(() => {
        this.requests = new Subscription();
        this.polling = false;
        this.outgoing = null;
        this.chat.set(null);
        this.closed.set(false);
        this.error.set('');
        this.draft.set('');
        this.sending.set(false);
        this.loadingEarlier.set(false);
        this.poll();
      });
      const timer = setInterval(() => this.poll(), POLL_MS);
      const requests = this.requests;
      onCleanup(() => {
        clearInterval(timer);
        requests.unsubscribe();
      });
    });
  }

  private poll(): void {
    if (this.polling || this.closed() || document.hidden) return;
    this.polling = true;
    this.requests.add(
      this.api.messages(this.username()).subscribe({
        next: (page) => {
          this.polling = false;
          this.error.set('');
          const follow = !this.chat() || this.nearEnd();
          this.chat.update((c) => withNewest(c, page.items, page.nextCursor));
          if (follow) this.scrollToEnd();
          if (page.items.some((m) => !m.mine && !m.read)) this.markRead();
        },
        error: (err: HttpErrorResponse) => {
          this.polling = false;
          // No longer friends, or no such person. A failed refresh of an open chat is simply tried again.
          if (err.status === 403 || err.status === 404) this.closed.set(true);
          else this.error.set(apiError(err));
        },
      }),
    );
  }

  private markRead(): void {
    this.requests.add(
      this.api
        .readMessages(this.username())
        .subscribe({ next: () => this.community.refresh(), error: () => undefined }),
    );
  }

  protected loadEarlier(): void {
    const cursor = this.chat()?.earlier;
    if (!cursor || this.loadingEarlier()) return;
    this.loadingEarlier.set(true);
    this.requests.add(
      this.api.messages(this.username(), cursor).subscribe({
        next: (page) => {
          this.loadingEarlier.set(false);
          const el = this.list()?.nativeElement;
          const fromEnd = el ? el.scrollHeight - el.scrollTop : 0;
          this.chat.update((c) => c && withEarlier(c, page.items, page.nextCursor));
          // What was being read stays in place.
          if (el) afterNextRender(() => (el.scrollTop = el.scrollHeight - fromEnd), { injector: this.injector });
        },
        error: (err) => {
          this.loadingEarlier.set(false);
          this.fail(err);
        },
      }),
    );
  }

  /** Enter sends, Shift+Enter starts a line; Enter that only confirms a word of an input method does neither. */
  protected onEnter(event: KeyboardEvent): void {
    if (event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.send();
  }

  protected send(): void {
    const body = this.draft().trim();
    if (!body || !this.chat() || this.sending()) return;
    if (this.outgoing?.body !== body) this.outgoing = { id: crypto.randomUUID(), body };
    this.sending.set(true);
    this.requests.add(
      this.api.sendMessage(this.username(), this.outgoing.id, body).subscribe({
        next: (m) => {
          this.sending.set(false);
          this.outgoing = null;
          // Keeps what was typed meanwhile.
          if (this.draft().trim() === body) this.draft.set('');
          this.chat.update((c) => c && withEarlier(c, [m], c.earlier));
          this.scrollToEnd();
        },
        error: (err) => {
          this.sending.set(false);
          this.fail(err);
        },
      }),
    );
  }

  private unfriend(name: string): void {
    if (confirm(t('Remove @{name} from friends? The chat will close.', { name }))) this.leave(this.api.unfriend(name));
  }

  private block(name: string): void {
    if (confirm(t('Block @{name}? You will not see each other in the community.', { name })))
      this.leave(this.api.block(name));
  }

  private leave(request: Observable<void>): void {
    request.subscribe({
      next: () => {
        this.community.refresh();
        this.router.navigate(['/community']);
      },
      error: (err) => this.fail(err),
    });
  }

  private fail(err: unknown): void {
    this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
  }

  private nearEnd(): boolean {
    const el = this.list()?.nativeElement;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END_PX;
  }

  private scrollToEnd(): void {
    afterNextRender(
      () => {
        const el = this.list()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      },
      { injector: this.injector },
    );
  }
}
