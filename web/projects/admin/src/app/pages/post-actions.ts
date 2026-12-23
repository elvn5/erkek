import { Injectable, inject } from '@angular/core';
import { Post } from '@erkek/shared';
import { AdminApi } from '../admin-api';
import { AskService } from '../ask.service';
import { KIND_LABELS, kindOf } from '../format';

@Injectable({ providedIn: 'root' })
export class PostActions {
  private readonly api = inject(AdminApi);
  private readonly ask = inject(AskService);

  delete(post: Post, done: () => void): void {
    const kind = KIND_LABELS[kindOf(post)];
    this.ask.delete({
      header: `Delete this ${kind.toLowerCase()}?`,
      message: `“${post.title || post.body}” by @${post.author.username} will be deleted with its likes and reposts. This cannot be undone.`,
      request: () => this.api.deletePost(post.id),
      success: `${kind} deleted`,
      done,
    });
  }
}
