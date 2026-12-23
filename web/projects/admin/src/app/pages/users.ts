import { Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AdminUserPage, AuthService } from '@erkek/shared';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Paginator } from 'primeng/paginator';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { AdminApi } from '../admin-api';
import { shortDate } from '../format';
import { ListPage } from '../ui/list-page';
import { LoadError } from '../ui/load-error';
import { UserActions } from './user-actions';

@Component({
  selector: 'adm-users',
  imports: [RouterLink, Button, InputText, Paginator, Skeleton, Tag, LoadError],
  template: `
    <div class="page-head">
      <h1 class="page-title">Users</h1>
      <p-button label="New user" icon="pi pi-plus" routerLink="/users/new" />
    </div>
    <div class="filters">
      <input
        pInputText
        type="search"
        placeholder="Email, name or username"
        aria-label="Search users"
        [value]="q()"
        (input)="search($any($event.target).value)"
      />
    </div>

    @if (list.error()) {
      <adm-load-error [error]="list.error()" (retry)="list.reload()" />
    } @else if (list.value(); as data) {
      @if (data.items.length) {
        <table class="list">
          <thead>
            <tr>
              <th>User</th>
              <th>Email</th>
              <th>Role</th>
              <th class="num">Posts</th>
              <th class="num">Quests done</th>
              <th>Joined</th>
              <th><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (u of data.items; track u.id) {
              <tr>
                <td class="main">
                  <a [routerLink]="['/users', u.id]">{{ u.name || u.username }}</a>
                  <span class="muted">&#64;{{ u.username }}</span>
                </td>
                <td class="wrap">
                  {{ u.email }}
                  @if (!u.emailVerifiedAt) {
                    <span class="muted">(not confirmed)</span>
                  }
                </td>
                <td><p-tag [value]="u.role" [severity]="u.role === 'admin' ? 'info' : 'secondary'" /></td>
                <td class="num" data-label="Posts">{{ u.postsCount }}</td>
                <td class="num" data-label="Quests done">{{ u.questsCompleted }}</td>
                <td data-label="Joined">{{ shortDate(u.createdAt) }}</td>
                <td class="actions">
                  <p-button
                    icon="pi pi-pencil"
                    [text]="true"
                    [rounded]="true"
                    [ariaLabel]="'Edit @' + u.username"
                    [routerLink]="['/users', u.id]"
                  />
                  <p-button
                    icon="pi pi-trash"
                    [text]="true"
                    [rounded]="true"
                    severity="danger"
                    [ariaLabel]="'Delete @' + u.username"
                    [disabled]="u.id === me()?.id"
                    (onClick)="actions.delete(u, reload)"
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
        <p class="empty muted">{{ q() ? 'No users match “' + q() + '”.' : 'There are no users yet.' }}</p>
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
export class UsersPage extends ListPage<AdminUserPage> {
  private readonly api = inject(AdminApi);
  protected readonly actions = inject(UserActions);
  protected readonly me = inject(AuthService).user;
  protected readonly shortDate = shortDate;

  protected readonly list = rxResource({
    params: () => ({ q: this.q(), page: this.page(), limit: this.pageSize }),
    stream: ({ params }) => this.api.users(params),
  });
  protected readonly reload = () => void this.list.reload();
}
