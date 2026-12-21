import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Post } from '@erkek/shared';
import { Subject } from 'rxjs';

/** Opens the story editor or the reply dialog from anywhere and announces published posts. */
@Injectable({ providedIn: 'root' })
export class ComposeService {
  readonly open = signal(false);
  readonly replyTo = signal<Post | null>(null);
  /** Every post published through the app (story editor, dialog or inline reply box). */
  readonly posted = new Subject<Post>();

  private readonly router = inject(Router);

  /** New top-level posts are stories, written in the full-screen editor; replies use the dialog. */
  compose(replyTo: Post | null = null): void {
    if (!replyTo) {
      this.router.navigate(['/write']);
      return;
    }
    this.replyTo.set(replyTo);
    this.open.set(true);
  }

  close(): void {
    this.open.set(false);
    this.replyTo.set(null);
  }
}
