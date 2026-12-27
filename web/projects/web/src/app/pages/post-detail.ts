import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { AuthService, Post, PostDetail, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { ProgressSpinner } from 'primeng/progressspinner';
import { ComposeService } from '../core/compose.service';
import { compactNumber, counted, displayName, fullTime, shortDate } from '../core/format';
import { TPipe, t, tryT } from '../core/i18n/i18n';
import { SeoService } from '../core/seo.service';
import { Avatar } from '../ui/avatar';
import { Composer } from '../ui/composer';
import { FeedList, FeedLoader } from '../ui/feed-list';
import { PageHeader } from '../ui/page-header';
import { PostCard } from '../ui/post-card';
import { RichText } from '../ui/rich-text';

/** A post on its own page: the thread above it, the post in large type, the reply box and replies. */
@Component({
  selector: 'app-post-detail',
  imports: [RouterLink, PageHeader, PostCard, Avatar, RichText, Composer, FeedList, ProgressSpinner, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header tone="stories" [back]="true" [title]="(detail()?.post?.title ? 'Story' : 'Post') | t" />
    @if (detail(); as d) {
      @for (a of d.ancestors; track a.id) {
        <app-post [post]="a" [threadLine]="true" [showReplyingTo]="false" />
      }
      @let p = d.post;
      @if (p.title) {
        <article class="post-focus story">
          <header>
            <h1 class="story-title">{{ p.title }}</h1>
            @if (p.subtitle) {
              <p class="story-subtitle">{{ p.subtitle }}</p>
            }
            <div class="story-byline">
              <app-avatar [user]="p.author" />
              <div class="grow">
                <a class="post-name" rel="author" [routerLink]="['/', p.author.username]">{{ name(p.author) }}</a>
                <div class="muted">
                  {{ '{n} min read' | t: { n: p.readingMinutes } }} ·
                  <time [attr.datetime]="p.createdAt">{{ date(p.createdAt) }}</time>
                  @if (p.updatedAt) {
                    · {{ 'Edited' | t }}
                    <time class="sr-only" [attr.datetime]="p.updatedAt">{{ date(p.updatedAt) }}</time>
                  }
                </div>
              </div>
              @if (p.author.id === me()) {
                <a
                  class="p-button p-button-sm p-button-outlined p-button-secondary story-edit"
                  [routerLink]="['/write', p.id]"
                >
                  <i class="pi pi-pencil"></i> {{ 'Edit' | t }}
                </a>
              }
            </div>
          </header>
          @if (p.coverUrl) {
            <figure class="story-figure">
              <img class="story-cover" [src]="p.coverUrl" [alt]="p.title" />
            </figure>
          }
          <section class="story-content" [innerHTML]="p.contentHtml ?? ''"></section>
          <footer>
            <p class="post-focus-time muted">
              <time [attr.datetime]="p.createdAt">{{ time(p.createdAt) }}</time> ·
              <b class="text">{{ count(p.viewCount) }}</b>
              {{ views(p.viewCount) }}
            </p>
            <div class="post-focus-actions">
              <app-post [post]="p" class="actions-only" (deleted)="gone()" />
            </div>
          </footer>
        </article>
      } @else {
        <article class="post-focus">
          <h1 class="sr-only">{{ 'Post by {name}' | t: { name: name(p.author) } }}</h1>
          <header class="post-focus-head">
            <app-avatar [user]="p.author" />
            <div class="grow">
              <a class="post-name" rel="author" [routerLink]="['/', p.author.username]">{{ name(p.author) }}</a>
              <div>
                <a class="post-handle" [routerLink]="['/', p.author.username]">&#64;{{ p.author.username }}</a>
              </div>
            </div>
          </header>
          @if (p.replyToUsername && !d.ancestors.length) {
            <div class="post-replying">
              {{ 'Replying to' | t }} <a [routerLink]="['/', p.replyToUsername]">&#64;{{ p.replyToUsername }}</a>
            </div>
          }
          <p class="post-focus-text"><app-rich-text [text]="p.body" /></p>
          <footer>
            <p class="post-focus-time muted">
              <time [attr.datetime]="p.createdAt">{{ time(p.createdAt) }}</time> ·
              <b class="text">{{ count(p.viewCount) }}</b>
              {{ views(p.viewCount) }}
            </p>
            <div class="post-focus-actions">
              <app-post [post]="p" class="actions-only" (deleted)="gone()" />
            </div>
          </footer>
        </article>
      }
      <section [attr.aria-label]="'Replies' | t">
        @if (me()) {
          <div class="inline-composer reply-composer">
            <app-composer [replyTo]="d.post" [compact]="true" />
          </div>
        } @else {
          <p class="signin-prompt">
            <a class="pill-btn pill-accent" routerLink="/login" [queryParams]="{ returnUrl: here() }">{{
              'Sign in' | t
            }}</a>
            {{ 'to reply, like and follow.' | t }}
          </p>
        }
        <app-feed [loader]="replies()" emptyTitle="" />
      </section>
    } @else if (missing()) {
      <div class="empty">
        <h2>{{ 'Hmm…this page doesn’t exist.' | t }}</h2>
        <p>{{ 'The post may have been deleted.' | t }}</p>
      </div>
    } @else {
      <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
    }
  `,
})
export class PostDetailPage {
  private readonly api = inject(SocialApi);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);

  readonly id = input.required<string>();
  readonly username = input<string>('');

  protected readonly detail = signal<PostDetail | null>(null);
  protected readonly missing = signal(false);
  protected readonly replies = computed<FeedLoader>(() => {
    const id = this.id();
    return (cursor) => this.api.replies(id, cursor);
  });
  private readonly feed = viewChild(FeedList);
  protected name = displayName;
  protected time = fullTime;
  protected count = compactNumber;
  protected views = (n: number) => counted('View|Views', n);
  private readonly auth = inject(AuthService);
  protected readonly me = computed(() => this.auth.user()?.id);
  protected date = shortDate;

  private readonly seo = inject(SeoService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly here = computed(() => `/${this.username()}/status/${this.id()}`);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.seo.clear());
    effect(() => {
      const id = this.id();
      this.detail.set(null);
      this.missing.set(false);
      this.api.post(id).subscribe({
        next: (d) => {
          this.detail.set(d);
          this.describe(d.post);
          if (!this.browser) return;
          window.scrollTo({ top: 0 });
          if (this.auth.isLoggedIn()) this.api.recordView(id).subscribe({ error: () => undefined }); // counts the view
        },
        error: (err: HttpErrorResponse) => {
          if (err.status === 404) {
            this.missing.set(true);
            this.seo.notFound(t('Post not found'));
          } else this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
        },
      });
    });
    inject(ComposeService)
      .posted.pipe(takeUntilDestroyed())
      .subscribe((p: Post) => {
        const d = this.detail();
        if (d && p.replyToId === d.post.id) {
          this.feed()?.prepend(p);
          this.detail.set({ ...d, post: { ...d.post, replyCount: d.post.replyCount + 1 } });
        }
      });
  }

  /** Title, description, canonical URL and schema.org data for search engines and link previews. */
  private describe(p: Post): void {
    const author = displayName(p.author);
    const path = `/${p.author.username}/status/${p.id}`;
    const authorUrl = this.seo.absolute(`/${p.author.username}`);
    const title = p.title || `${author}: “${clip(p.body, 60)}”`;
    this.seo.set({
      title,
      description: p.subtitle || p.body,
      path,
      image: p.coverUrl || undefined,
      type: 'article',
      published: p.createdAt,
      modified: p.updatedAt,
      author: authorUrl,
      jsonLd: {
        '@type': p.title ? 'BlogPosting' : 'SocialMediaPosting',
        headline: clip(title, 110),
        description: p.subtitle || p.body,
        datePublished: p.createdAt,
        ...(p.updatedAt ? { dateModified: p.updatedAt } : {}),
        ...(p.coverUrl ? { image: this.seo.absolute(p.coverUrl) } : {}),
        author: { '@type': 'Person', name: author, url: authorUrl },
        mainEntityOfPage: this.seo.absolute(path),
        ...(p.readingMinutes ? { timeRequired: `PT${p.readingMinutes}M` } : {}),
        interactionStatistic: [
          {
            '@type': 'InteractionCounter',
            interactionType: 'https://schema.org/LikeAction',
            userInteractionCount: p.likeCount,
          },
          {
            '@type': 'InteractionCounter',
            interactionType: 'https://schema.org/CommentAction',
            userInteractionCount: p.replyCount,
          },
        ],
      },
    });
  }

  protected gone(): void {
    this.router.navigate(['/home']);
  }
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max - 1) + '…';
}
