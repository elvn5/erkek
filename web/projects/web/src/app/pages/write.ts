import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ArticleInput, AuthService, Post, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Editor } from 'primeng/editor';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Tooltip } from 'primeng/tooltip';
import { ComposeService } from '../core/compose.service';

const DRAFT_KEY = 'erkek.storyDraft';
const MAX_TITLE = 150;
const MAX_SUBTITLE = 200;
const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

/** The subset of Quill the editor uses. */
interface QuillLike {
  getModule(name: 'toolbar'): { addHandler(format: string, fn: () => void): void };
  getSelection(focus?: boolean): { index: number; length: number } | null;
  getLength(): number;
  getText(index?: number, length?: number): string;
  insertText(index: number, text: string, source?: string): void;
  insertEmbed(index: number, type: string, value: string, source?: string): void;
  setSelection(index: number, length?: number, source?: string): void;
  focus(): void;
}

/**
 * Medium-style story editor: cover image, title, subtitle and a formatted body (headings, bold,
 * italic, links, quotes, lists, code, images). /write starts a new story (kept as a local draft
 * until published); /write/:id edits one of your stories.
 */
@Component({
  selector: 'app-write',
  imports: [FormsModule, RouterLink, Button, Editor, ProgressSpinner, Tooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="write-page">
      <header class="write-top">
        <a routerLink="/home" class="icon-btn" aria-label="Close" pTooltip="Close" tooltipPosition="bottom">
          <i class="pi pi-times"></i>
        </a>
        <span class="write-state muted">
          {{ id() ? 'Editing' : 'Draft' }}
          @if (auth.user(); as me) {
            in &#64;{{ me.username }}
          }
          @if (savedNote()) {
            · {{ savedNote() }}
          }
        </span>
        <span class="spacer"></span>
        <p-button
          [label]="id() ? 'Save' : 'Publish'"
          [loading]="busy()"
          [disabled]="!canPublish()"
          (onClick)="publish()"
          [rounded]="true"
          size="small"
          severity="success"
        />
      </header>

      @if (loading()) {
        <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
      } @else {
        <main class="write-main">
          <input
            #coverFile
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            hidden
            (change)="pickCover($event)"
          />
          <input
            #inlineFile
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            hidden
            (change)="pickInline($event)"
          />

          @if (cover()) {
            <figure class="write-cover">
              <img [src]="cover()" alt="Cover image" />
              <div class="write-cover-actions">
                <p-button
                  icon="pi pi-refresh"
                  [rounded]="true"
                  severity="secondary"
                  pTooltip="Replace"
                  ariaLabel="Replace cover"
                  (onClick)="coverFile.click()"
                />
                <p-button
                  icon="pi pi-trash"
                  [rounded]="true"
                  severity="secondary"
                  pTooltip="Remove"
                  ariaLabel="Remove cover"
                  (onClick)="cover.set('')"
                />
              </div>
            </figure>
          } @else {
            <button type="button" class="write-add-cover" [disabled]="uploading()" (click)="coverFile.click()">
              <i class="pi pi-image"></i> {{ uploading() ? 'Uploading…' : 'Add a cover image' }}
            </button>
          }

          <textarea
            #titleBox
            class="write-title"
            rows="1"
            placeholder="Title"
            aria-label="Title"
            [maxlength]="maxTitle"
            [ngModel]="title()"
            (ngModelChange)="title.set($event)"
            (input)="autosize(titleBox)"
            (keydown.enter)="$event.preventDefault()"
          ></textarea>
          <textarea
            #subtitleBox
            class="write-subtitle"
            rows="1"
            placeholder="Subtitle (optional)"
            aria-label="Subtitle"
            [maxlength]="maxSubtitle"
            [ngModel]="subtitle()"
            (ngModelChange)="subtitle.set($event)"
            (input)="autosize(subtitleBox)"
            (keydown.enter)="$event.preventDefault()"
          ></textarea>

          <p-editor
            class="write-editor"
            placeholder="Tell your story…"
            [formats]="formats"
            [ngModel]="html()"
            (ngModelChange)="html.set($event ?? '')"
            (onTextChange)="words.set(countWords($event.textValue))"
            (onInit)="initEditor($event.editor)"
          >
            <ng-template #header>
              <span class="ql-formats">
                <button type="button" class="ql-header" value="2" aria-label="Heading"></button>
                <button type="button" class="ql-header" value="3" aria-label="Subheading"></button>
              </span>
              <span class="ql-formats">
                <button type="button" class="ql-bold" aria-label="Bold"></button>
                <button type="button" class="ql-italic" aria-label="Italic"></button>
                <button type="button" class="ql-underline" aria-label="Underline"></button>
                <button type="button" class="ql-strike" aria-label="Strikethrough"></button>
                <button type="button" class="ql-link" aria-label="Link"></button>
              </span>
              <span class="ql-formats">
                <button type="button" class="ql-blockquote" aria-label="Quote"></button>
                <button type="button" class="ql-code-block" aria-label="Code"></button>
                <button type="button" class="ql-list" value="ordered" aria-label="Numbered list"></button>
                <button type="button" class="ql-list" value="bullet" aria-label="Bulleted list"></button>
              </span>
              <span class="ql-formats">
                <button type="button" class="ql-image" aria-label="Image"></button>
              </span>
            </ng-template>
          </p-editor>
          <p class="write-foot muted">
            {{ words() }} {{ words() === 1 ? 'word' : 'words' }} · {{ minutes() }} min read · images up to 5 MB
          </p>
        </main>
      }
    </div>
  `,
})
export class WritePage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(SocialApi);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly compose = inject(ComposeService);

  /** Set on /write/:id: the story being edited. */
  readonly id = input<string>('');

  protected readonly maxTitle = MAX_TITLE;
  protected readonly maxSubtitle = MAX_SUBTITLE;
  protected readonly formats = [
    'header',
    'bold',
    'italic',
    'underline',
    'strike',
    'link',
    'blockquote',
    'code-block',
    'list',
    'image',
  ];

  protected readonly title = signal('');
  protected readonly subtitle = signal('');
  protected readonly cover = signal('');
  protected readonly html = signal('');
  protected readonly words = signal(0);
  protected readonly busy = signal(false);
  protected readonly uploading = signal(false);
  protected readonly loading = signal(false);
  protected readonly savedNote = signal('');

  protected readonly minutes = computed(() => Math.max(1, Math.ceil(this.words() / 200)));
  protected readonly canPublish = computed(
    () => !this.busy() && !this.uploading() && this.title().trim().length > 0 && this.words() > 0,
  );

  private quill: QuillLike | null = null;
  private readonly titleBox = viewChild<ElementRef<HTMLTextAreaElement>>('titleBox');
  private readonly subtitleBox = viewChild<ElementRef<HTMLTextAreaElement>>('subtitleBox');
  private readonly inlineFile = viewChild<ElementRef<HTMLInputElement>>('inlineFile');

  constructor() {
    // Load the story being edited, or the local draft of a new one.
    effect(() => {
      const id = this.id();
      untracked(() => (id ? this.loadStory(id) : this.restoreDraft()));
    });
    // Keep a new story as a local draft while writing.
    effect(() => {
      const draft: ArticleInput = {
        title: this.title(),
        subtitle: this.subtitle(),
        coverUrl: this.cover(),
        contentHtml: this.html(),
      };
      if (untracked(() => this.id())) return;
      if (draft.title || draft.subtitle || draft.coverUrl || draft.contentHtml) {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        this.savedNote.set('Saved locally');
      }
    });
    afterNextRender(() => this.resizeBoxes());
  }

  protected countWords(text: string | undefined): number {
    return (text ?? '').split(/\s+/).filter(Boolean).length;
  }

  protected autosize(el: HTMLTextAreaElement | null | undefined): void {
    if (!el?.style) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }

  protected initEditor(editor: unknown): void {
    this.quill = editor as QuillLike;
    // Images go through the upload endpoint instead of being inlined as data: URLs.
    this.quill.getModule('toolbar').addHandler('image', () => this.inlineFile()?.nativeElement.click());
    this.words.set(this.countWords(this.quill.getText()));
  }

  protected pickCover(e: Event): void {
    const file = this.takeFile(e);
    if (!file) return;
    this.upload(file, (url) => this.cover.set(url));
  }

  protected pickInline(e: Event): void {
    const file = this.takeFile(e);
    const q = this.quill;
    if (!file || !q) return;
    const at = q.getSelection(true)?.index ?? q.getLength();
    this.upload(file, (url) => {
      // Give the image a line of its own, so writing continues in a new paragraph below it.
      let i = at;
      if (i > 0 && q.getText(i - 1, 1) !== '\n') q.insertText(i++, '\n', 'user');
      q.insertEmbed(i, 'image', url, 'user');
      if (q.getText(i + 1, 1) !== '\n') q.insertText(i + 1, '\n', 'user');
      q.setSelection(i + 2, 0, 'user');
    });
  }

  protected publish(): void {
    if (!this.canPublish()) return;
    const input: ArticleInput = {
      title: this.title().trim(),
      subtitle: this.subtitle().trim(),
      coverUrl: this.cover(),
      contentHtml: this.html(),
    };
    const id = this.id();
    this.busy.set(true);
    const req = id ? this.api.updateArticle(id, input) : this.api.createArticle(input);
    req.subscribe({
      next: (post: Post) => {
        this.busy.set(false);
        if (!id) {
          localStorage.removeItem(DRAFT_KEY);
          this.compose.posted.next(post);
        }
        this.toast.add({
          severity: 'info',
          summary: id ? 'Your story was updated.' : 'Your story is published.',
          life: 2500,
        });
        this.router.navigate(['/', post.author.username, 'status', post.id]);
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.add({ severity: 'error', summary: apiError(err), life: 4000 });
      },
    });
  }

  private takeFile(e: Event): File | null {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0] ?? null;
    el.value = ''; // picking the same file again still fires (change)
    if (!file) return null;
    if (!IMAGE_TYPES.includes(file.type)) {
      this.toast.add({ severity: 'error', summary: 'Use a JPEG, PNG, GIF or WebP image.', life: 4000 });
      return null;
    }
    if (file.size > MAX_IMAGE) {
      this.toast.add({ severity: 'error', summary: 'Images can be at most 5 MB.', life: 4000 });
      return null;
    }
    return file;
  }

  private upload(file: File, done: (url: string) => void): void {
    this.uploading.set(true);
    this.api.uploadImage(file).subscribe({
      next: ({ url }) => {
        this.uploading.set(false);
        done(url);
      },
      error: (err) => {
        this.uploading.set(false);
        this.toast.add({ severity: 'error', summary: apiError(err), life: 4000 });
      },
    });
  }

  private loadStory(id: string): void {
    this.loading.set(true);
    this.api.post(id).subscribe({
      next: ({ post }) => {
        if (post.author.id !== this.auth.user()?.id || !post.title) {
          this.router.navigate(['/', post.author.username, 'status', post.id]);
          return;
        }
        this.title.set(post.title);
        this.subtitle.set(post.subtitle);
        this.cover.set(post.coverUrl);
        this.html.set(post.contentHtml ?? '');
        this.loading.set(false);
        queueMicrotask(() => this.resizeBoxes());
      },
      error: (err: HttpErrorResponse) => {
        this.toast.add({ severity: 'error', summary: apiError(err), life: 4000 });
        this.router.navigate(['/home']);
      },
    });
  }

  private restoreDraft(): void {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Partial<ArticleInput> | null;
      if (!d) return;
      this.title.set(d.title ?? '');
      this.subtitle.set(d.subtitle ?? '');
      this.cover.set(d.coverUrl ?? '');
      this.html.set(d.contentHtml ?? '');
      this.savedNote.set('Draft restored');
    } catch {
      localStorage.removeItem(DRAFT_KEY);
    }
  }

  private resizeBoxes(): void {
    this.autosize(this.titleBox()?.nativeElement);
    this.autosize(this.subtitleBox()?.nativeElement);
  }
}
