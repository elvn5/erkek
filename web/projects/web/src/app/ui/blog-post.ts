import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Post, UserRef } from '@erkek/shared';
import { displayName, longDate } from '../core/format';
import { Avatar } from './avatar';
import { RichText } from './rich-text';

/** One entry of the blog-style feed: title, author and date, cover image, excerpt and a Details link. */
@Component({
  selector: 'app-blog-post',
  imports: [RouterLink, Avatar, RichText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = post();
    <article class="blog-post">
      @if (repostedBy(); as r) {
        <div class="blog-post-context muted">
          <i class="pi pi-sync"></i>
          <a [routerLink]="['/', r.username]">{{ name(r) }} reposted</a>
        </div>
      }
      @if (p.title) {
        <h2 class="blog-post-title">
          <a [routerLink]="permalink()">{{ p.title }}</a>
        </h2>
      }
      <div class="blog-post-meta">
        <app-avatar [user]="p.author" [size]="24" />
        <a class="blog-post-author" [routerLink]="['/', p.author.username]">{{ name(p.author) }}</a>
        <span class="muted">·</span>
        <time class="muted" [attr.datetime]="p.createdAt">{{ date() }}</time>
      </div>
      @if (p.coverUrl) {
        <a class="blog-post-cover" [routerLink]="permalink()" tabindex="-1" aria-hidden="true">
          <img [src]="p.coverUrl" alt="" loading="lazy" />
        </a>
      }
      <div class="blog-post-text">
        @if (p.title) {
          {{ p.subtitle || p.body }}
        } @else {
          <app-rich-text [text]="p.body" />
        }
      </div>
      <a class="blog-post-details" [routerLink]="permalink()">Details <i class="pi pi-arrow-right"></i></a>
    </article>
  `,
})
export class BlogPost {
  readonly post = input.required<Post>();
  readonly repostedBy = input<UserRef | null>(null);
  protected name = displayName;
  protected readonly date = computed(() => longDate(this.post().createdAt));
  protected readonly permalink = computed(() => ['/', this.post().author.username, 'status', this.post().id]);
}
