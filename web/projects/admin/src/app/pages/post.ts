import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminUser, Post, apiError } from '@erkek/shared';
import { AutoComplete } from 'primeng/autocomplete';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';
import { Skeleton } from 'primeng/skeleton';
import { Textarea } from 'primeng/textarea';
import { of } from 'rxjs';
import { AdminApi } from '../admin-api';
import { AskService } from '../ask.service';
import { KIND_LABELS, charCount, dateTime, kindOf } from '../format';
import { LoadError } from '../ui/load-error';
import { StoryEditor } from '../ui/story-editor';
import { PostActions } from './post-actions';

const MAX_BODY = 280;

/** /posts/new publishes a story or a short post as a user; /posts/:id shows and edits a post. */
@Component({
  selector: 'adm-post',
  imports: [
    FormsModule,
    RouterLink,
    AutoComplete,
    Button,
    Message,
    SelectButton,
    Skeleton,
    Textarea,
    LoadError,
    StoryEditor,
  ],
  template: `
    <a routerLink="/posts" class="back"><i class="pi pi-arrow-left"></i> Posts</a>
    <div class="page-head">
      <h1 class="page-title">{{ saved() ? labels[kind()] : id() ? 'Post' : 'New post' }}</h1>
      @if (saved(); as p) {
        <p-button
          label="Delete"
          icon="pi pi-trash"
          severity="danger"
          [outlined]="true"
          (onClick)="actions.delete(p, back)"
        />
      }
    </div>

    @if (post.error()) {
      <adm-load-error [error]="post.error()" (retry)="post.reload()" />
    } @else if (id() && !saved()) {
      <p-skeleton height="420px" borderRadius="12px" aria-busy="true" aria-label="Loading" />
    } @else {
      @if (saved(); as p) {
        <p class="muted facts">
          By <a [routerLink]="['/users', p.author.id]">&#64;{{ p.author.username }}</a> · {{ dateTime(p.createdAt) }}
          @if (p.updatedAt) {
            · edited {{ dateTime(p.updatedAt) }}
          }
          · {{ p.viewCount }} views · {{ p.likeCount }} likes · {{ p.replyCount }} replies
          @if (p.replyToId) {
            · <a [routerLink]="['/posts', p.replyToId]">in reply to &#64;{{ p.replyToUsername }}</a>
          }
        </p>
      }
      <form class="panel stack" (ngSubmit)="save()">
        @if (!id()) {
          <p-selectbutton
            name="kind"
            [options]="newKinds"
            optionLabel="label"
            optionValue="value"
            [allowEmpty]="false"
            [ngModel]="newKind()"
            (ngModelChange)="newKind.set($event)"
          />
          <div class="field">
            <label for="author">Author</label>
            <p-autocomplete
              inputId="author"
              name="author"
              placeholder="Search by email, name or username"
              [suggestions]="authors()"
              (completeMethod)="findAuthors($event.query)"
              [optionLabel]="authorLabel"
              [forceSelection]="true"
              [ngModel]="author()"
              (ngModelChange)="author.set($event)"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        }
        @if (kind() === 'story') {
          <adm-story-editor [(title)]="title" [(subtitle)]="subtitle" [(cover)]="cover" [(html)]="html" />
        } @else {
          <div class="field">
            <label for="body">Text</label>
            <textarea pTextarea id="body" name="body" rows="5" [(ngModel)]="body"></textarea>
            <small [class]="bodyLength() > maxBody ? 'error' : 'muted'">{{ bodyLength() }} / {{ maxBody }}</small>
          </div>
        }
        @if (error()) {
          <p-message severity="error">{{ error() }}</p-message>
        }
        <div class="form-actions">
          <p-button type="submit" [label]="id() ? 'Save' : 'Publish'" [loading]="busy()" [disabled]="!valid()" />
        </div>
      </form>
    }
  `,
})
export class PostPage {
  private readonly api = inject(AdminApi);
  private readonly ask = inject(AskService);
  private readonly router = inject(Router);
  protected readonly actions = inject(PostActions);

  /** Empty on /posts/new. */
  readonly id = input('', { transform: (v: string | undefined) => v ?? '' });

  protected readonly labels = KIND_LABELS;
  protected readonly maxBody = MAX_BODY;
  protected readonly dateTime = dateTime;
  protected readonly newKinds = [
    { value: 'story', label: 'Story' },
    { value: 'short', label: 'Short post' },
  ];

  protected readonly post = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => (id ? this.api.post(id) : of(undefined)),
  });
  protected readonly saved = computed(() => (this.post.hasValue() ? this.post.value() : undefined));
  protected readonly newKind = signal<'story' | 'short'>('story');
  protected readonly kind = computed(() => {
    const p = this.saved();
    return p ? kindOf(p) : this.newKind();
  });

  protected readonly author = signal<AdminUser | null>(null);
  protected readonly authors = signal<AdminUser[]>([]);
  protected readonly title = signal('');
  protected readonly subtitle = signal('');
  protected readonly cover = signal('');
  protected readonly html = signal('');
  protected readonly body = signal('');
  protected readonly bodyLength = computed(() => charCount(this.body()));
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly valid = computed(() => {
    // While typing, the author field holds the text typed so far.
    if (!this.id() && !this.author()?.id) return false;
    if (this.kind() === 'story') return !!this.title().trim() && hasText(this.html());
    return this.bodyLength() > 0 && this.bodyLength() <= MAX_BODY;
  });

  constructor() {
    effect(() => {
      const p = this.saved();
      if (p) this.fill(p);
    });
  }

  protected readonly authorLabel = (u: AdminUser) => `@${u.username} · ${u.email}`;
  protected readonly back = () => void this.router.navigate(['/posts']);

  protected findAuthors(q: string): void {
    this.api.users({ q, page: 1, limit: 10 }).subscribe({
      next: (page) => this.authors.set(page.items),
      error: (e) => {
        this.authors.set([]);
        this.ask.error(e);
      },
    });
  }

  protected save(): void {
    if (!this.valid() || this.busy()) return;
    const id = this.id();
    const content =
      this.kind() === 'story'
        ? {
            title: this.title().trim(),
            subtitle: this.subtitle().trim(),
            coverUrl: this.cover(),
            contentHtml: this.html(),
          }
        : { body: this.body().trim() };
    this.busy.set(true);
    this.error.set('');
    const request = id
      ? this.api.updatePost(id, content)
      : this.api.createPost({ ...content, authorId: this.author()!.id });
    request.subscribe({
      next: (p) => {
        this.busy.set(false);
        this.ask.success(id ? 'Changes saved' : 'Published');
        if (id) this.post.set(p);
        else this.router.navigate(['/posts', p.id], { replaceUrl: true });
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiError(e));
      },
    });
  }

  private fill(p: Post): void {
    this.title.set(p.title);
    this.subtitle.set(p.subtitle);
    this.cover.set(p.coverUrl);
    this.html.set(p.contentHtml ?? '');
    this.body.set(p.title ? '' : p.body);
  }
}

/** The API refuses a story without words, for example one with only an image. */
function hasText(html: string): boolean {
  return !!new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim();
}
