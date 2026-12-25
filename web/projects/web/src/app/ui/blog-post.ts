import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Post, UserRef } from '@erkek/shared';
import { displayName, longDate } from '../core/format';
import { TPipe } from '../core/i18n/i18n';
import { Avatar } from './avatar';
import { RichText } from './rich-text';

/** One entry of the blog-style feed: title, author and date, cover image, excerpt and a Details link. */
@Component({
  selector: 'app-blog-post',
  imports: [RouterLink, Avatar, RichText, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = post();
    <article class="blog-post">
      @if (repostedBy(); as r) {
        <p class="blog-post-context muted">
          <i class="pi pi-sync" aria-hidden="true"></i>
          <a [routerLink]="['/', r.username]">{{ '{name} reposted' | t: { name: name(r) } }}</a>
        </p>
      }
      <header>
        @if (p.title) {
          <h2 class="blog-post-title">
            <a [routerLink]="permalink()">{{ p.title }}</a>
          </h2>
        }
        <div class="blog-post-meta">
          <app-avatar [user]="p.author" [size]="24" [link]="false" />
          <a class="blog-post-author" rel="author" [routerLink]="['/', p.author.username]">{{ name(p.author) }}</a>
          <span class="muted" aria-hidden="true">·</span>
          <time class="muted" [attr.datetime]="p.createdAt">{{ date() }}</time>
        </div>
      </header>
      @if (p.coverUrl) {
        <figure class="blog-post-cover">
          <a [routerLink]="permalink()" tabindex="-1">
            <img [src]="p.coverUrl" [alt]="p.title || ('Cover image' | t)" loading="lazy" decoding="async" />
          </a>
        </figure>
      }
      <p class="blog-post-text">
        @if (p.title) {
          {{ p.subtitle || p.body }}
        } @else {
          <app-rich-text [text]="p.body" />
        }
      </p>
      <footer>
        <a
          class="blog-post-details"
          [routerLink]="permalink()"
          [attr.aria-label]="
            'Details: {title}' | t: { title: p.title || ('Post by {name}' | t: { name: name(p.author) }) }
          "
          >{{ 'Details' | t }} <i class="pi pi-arrow-right" aria-hidden="true"></i
        ></a>
      </footer>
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
