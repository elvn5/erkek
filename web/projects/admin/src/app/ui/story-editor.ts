import { Component, ElementRef, inject, model, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SocialApi } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Editor } from 'primeng/editor';
import { InputText } from 'primeng/inputtext';
import { AskService } from '../ask.service';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_IMAGE = 5 * 1024 * 1024;

/** The subset of Quill used here. */
interface QuillLike {
  getModule(name: 'toolbar'): { addHandler(format: string, fn: () => void): void };
  getSelection(focus?: boolean): { index: number } | null;
  insertEmbed(index: number, type: string, value: string, source: string): void;
}

/** Title, subtitle, cover and formatted text of a story, with the same formats as the site's editor. */
@Component({
  selector: 'adm-story-editor',
  imports: [FormsModule, Button, Editor, InputText],
  template: `
    <div class="stack">
      <div class="field">
        <label for="title">Title</label>
        <input pInputText id="title" name="title" maxlength="150" [(ngModel)]="title" autocomplete="off" />
      </div>
      <div class="field">
        <label for="subtitle">Subtitle</label>
        <input pInputText id="subtitle" name="subtitle" maxlength="200" [(ngModel)]="subtitle" autocomplete="off" />
      </div>
      <div class="field">
        <span class="label">Cover</span>
        @if (cover()) {
          <img class="cover" [src]="cover()" alt="Cover" />
        }
        <div class="row">
          <p-button
            type="button"
            [label]="cover() ? 'Replace' : 'Upload image'"
            icon="pi pi-image"
            severity="secondary"
            [outlined]="true"
            [loading]="uploading()"
            (onClick)="choose('cover')"
          />
          @if (cover()) {
            <p-button type="button" label="Remove" severity="secondary" [text]="true" (onClick)="cover.set('')" />
          }
        </div>
      </div>
      <div class="field">
        <span class="label">Text</span>
        <p-editor
          name="html"
          class="story-text"
          [formats]="formats"
          [ngModel]="html()"
          (ngModelChange)="html.set($event ?? '')"
          (onInit)="init($event.editor)"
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
              <button type="button" class="ql-image" aria-label="Image"></button>
            </span>
          </ng-template>
        </p-editor>
      </div>
      <input #file type="file" [accept]="accept" hidden aria-label="Image file" (change)="upload(file)" />
    </div>
  `,
})
export class StoryEditor {
  private readonly api = inject(SocialApi);
  private readonly ask = inject(AskService);
  private readonly toast = inject(MessageService);

  readonly title = model('');
  readonly subtitle = model('');
  readonly cover = model('');
  readonly html = model('');

  protected readonly accept = IMAGE_TYPES.join(',');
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
  protected readonly uploading = signal(false);
  private readonly file = viewChild.required<ElementRef<HTMLInputElement>>('file');
  private quill: QuillLike | null = null;
  private target: 'cover' | 'text' = 'cover';

  protected init(editor: unknown): void {
    this.quill = editor as QuillLike;
    // Upload images instead of inlining them as data: URLs, which the server strips.
    this.quill.getModule('toolbar').addHandler('image', () => this.choose('text'));
  }

  protected choose(target: 'cover' | 'text'): void {
    this.target = target;
    this.file().nativeElement.click();
  }

  protected upload(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = ''; // picking the same file again still fires (change)
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE) {
      this.toast.add({ severity: 'error', summary: 'Use a JPEG, PNG, GIF or WebP image up to 5 MB', life: 6000 });
      return;
    }
    const target = this.target;
    this.uploading.set(true);
    this.api.uploadImage(file).subscribe({
      next: ({ url }) => {
        this.uploading.set(false);
        if (target === 'cover') this.cover.set(url);
        else this.quill?.insertEmbed(this.quill.getSelection(true)?.index ?? 0, 'image', url, 'user');
      },
      error: (e) => {
        this.uploading.set(false);
        this.ask.error(e);
      },
    });
  }
}
