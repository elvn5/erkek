import { Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminPostPage } from '@erkek/shared';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Paginator } from 'primeng/paginator';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { AdminApi, PostKind } from '../admin-api';
import { KIND_LABELS, kindOf, shortDate } from '../format';
import { ListPage } from '../ui/list-page';
import { LoadError } from '../ui/load-error';
import { PostActions } from './post-actions';

const KINDS: { value: PostKind; label: string }[] = [
  { value: 'all', label: 'All posts' },
  { value: 'story', label: 'Stories' },
  { value: 'short', label: 'Short posts' },
  { value: 'reply', label: 'Replies' },
];

@Component({
  selector: 'adm-posts',
  imports: [FormsModule, RouterLink, Button, InputText, Paginator, Select, Skeleton, Tag, LoadError],
  template: `
    <div class="page-head">
      <h1 class="page-title">Posts</h1>
      <p-button label="New post" icon="pi pi-plus" routerLink="/posts/new" />
    </div>
    <div class="filters">
      <input
        pInputText
        type="search"
        placeholder="Title, text or author"
        aria-label="Search posts"
        [value]="q()"
        (input)="search($any($event.target).value)"
      />
      <p-select
        [options]="kinds"
        optionLabel="label"
        optionValue="value"
        ariaLabel="Kind of posts"
        [ngModel]="kind()"
        (ngModelChange)="setQuery({ kind: $event === 'all' ? null : $event, page: null })"
      />
    </div>

    @if (list.error()) {
      <adm-load-error [error]="list.error()" (retry)="list.reload()" />
    } @else if (list.value(); as data) {
      @if (data.items.length) {
        <table class="list">
          <thead>
            <tr>
              <th>Post</th>
              <th>Author</th>
              <th>Kind</th>
              <th class="num">Likes</th>
              <th class="num">Replies</th>
              <th>Published</th>
              <th><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (p of data.items; track p.id) {
              <tr>
                <td class="main">
                  <a [routerLink]="['/posts', p.id]" class="clip">{{ p.title || p.body }}</a>
                </td>
                <td>
                  <a [routerLink]="['/users', p.author.id]">&#64;{{ p.author.username }}</a>
                </td>
                <td><p-tag [value]="labels[kindOf(p)]" severity="secondary" /></td>
                <td class="num" data-label="Likes">{{ p.likeCount }}</td>
                <td class="num" data-label="Replies">{{ p.replyCount }}</td>
                <td data-label="Published">{{ shortDate(p.createdAt) }}</td>
                <td class="actions">
                  <p-button
                    icon="pi pi-pencil"
                    [text]="true"
                    [rounded]="true"
                    ariaLabel="Edit post"
                    [routerLink]="['/posts', p.id]"
                  />
                  <p-button
                    icon="pi pi-trash"
                    [text]="true"
                    [rounded]="true"
                    severity="danger"
                    ariaLabel="Delete post"
                    (onClick)="actions.delete(p, reload)"
                  />
                </td>
              </tr>
            }
          </tbody>
        </table>
        @if (data.total > pageSize) {
          <p-paginator
            [first]="(page() - 1) * pageSize"
            [rows]="pageSize"
            [totalRecords]="data.total"
            [pageLinkSize]="3"
            (onPageChange)="goTo(($event.page ?? 0) + 1)"
          />
        }
        <p class="muted total">Total: {{ data.total }}</p>
      } @else {
        <p class="empty muted">
          {{ q() || kind() !== 'all' ? 'No posts match these filters.' : 'There are no posts yet.' }}
        </p>
      }
    } @else {
      <div class="stack" aria-busy="true" aria-label="Loading">
        @for (i of [1, 2, 3, 4, 5]; track i) {
          <p-skeleton height="44px" />
        }
      </div>
    }
  `,
})
export class PostsPage extends ListPage<AdminPostPage> {
  private readonly api = inject(AdminApi);
  protected readonly actions = inject(PostActions);

  readonly kind = input('all', {
    transform: (v: string | undefined): PostKind => KINDS.find((k) => k.value === v)?.value ?? 'all',
  });
  protected readonly kinds = KINDS;
  protected readonly labels = KIND_LABELS;
  protected readonly kindOf = kindOf;
  protected readonly shortDate = shortDate;

  protected readonly list = rxResource({
    params: () => ({ q: this.q(), page: this.page(), limit: this.pageSize, kind: this.kind() }),
    stream: ({ params }) => this.api.posts(params),
  });
  protected readonly reload = () => void this.list.reload();
}
