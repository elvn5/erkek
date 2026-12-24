import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, PLATFORM_ID, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService, Logo } from '@erkek/shared';
import { MenuItem } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { filter, map } from 'rxjs';
import { displayName } from '../core/format';
import { UnreadService } from '../core/unread.service';
import { Avatar } from '../ui/avatar';
import { ComposeDialog } from '../ui/compose-dialog';
import { Footer } from './footer';

/** App frame: a sticky top bar (logo left; notifications and the profile menu, or a sign-in icon, right) and the page column, with the footer below. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Avatar, Menu, ComposeDialog, Footer, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <a routerLink="/home" class="topbar-logo" aria-label="Erkek home">
        <app-logo />
      </a>
      <span class="spacer"></span>
      @if (!auth.user()) {
        <a
          class="topbar-btn"
          routerLink="/login"
          [queryParams]="{ returnUrl: url() }"
          aria-label="Sign in"
          title="Sign in"
        >
          <i class="pi pi-sign-in" aria-hidden="true"></i>
        </a>
      } @else {
        <a class="pill-btn pill-accent topbar-write" routerLink="/write" aria-label="Write a story">
          <i class="pi pi-pen-to-square" aria-hidden="true"></i><span class="topbar-write-label">Write</span>
        </a>
        <a
          routerLink="/notifications"
          routerLinkActive="active"
          class="topbar-btn"
          [class.topbar-alert]="unread.count() > 0"
          [attr.aria-label]="unread.count() > 0 ? 'Notifications, ' + unread.count() + ' unread' : 'Notifications'"
        >
          <i class="pi pi-bell"></i>
        </a>
      }
      @if (auth.user(); as me) {
        <button
          type="button"
          class="topbar-avatar"
          (click)="profile.toggle($event)"
          aria-label="Profile menu"
          aria-haspopup="menu"
        >
          <app-avatar [user]="me" [link]="false" [size]="36" />
        </button>
        <p-menu #profile [model]="profileMenu()" [popup]="true" appendTo="body" styleClass="profile-menu">
          <ng-template #start>
            <a class="profile-menu-head" [routerLink]="['/', me.username]" (click)="profile.hide()">
              <app-avatar [user]="me" [link]="false" [size]="40" />
              <span class="profile-menu-text">
                <b class="ellipsis">{{ name(me) }}</b>
                <span class="muted ellipsis">&#64;{{ me.username }}</span>
              </span>
            </a>
          </ng-template>
        </p-menu>
      }
    </header>

    <div class="shell" [class.shell-wide]="wide()">
      <main class="column">
        <router-outlet />
      </main>
    </div>
    <app-footer />
    <app-compose-dialog />
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly unread = inject(UnreadService);
  private readonly router = inject(Router);
  protected name = displayName;

  protected readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Settings use a wider column for their detail pane. */
  protected readonly wide = computed(() => this.url().startsWith('/settings'));

  protected readonly profileMenu = computed<MenuItem[]>(() => {
    const unread = this.unread.count();
    return [
      {
        label: 'Notifications',
        icon: 'pi pi-bell',
        routerLink: '/notifications',
        badge: unread > 0 ? (unread > 99 ? '99+' : String(unread)) : undefined,
      },
      { label: 'Quests', icon: 'pi pi-map', routerLink: '/quests' },
      { label: 'Settings', icon: 'pi pi-cog', routerLink: '/settings' },
      { separator: true },
      { label: 'Log out', icon: 'pi pi-sign-out', command: () => this.logout() },
    ];
  });

  constructor() {
    // Polls the unread count in the browser while signed in (the server renders signed out).
    if (isPlatformBrowser(inject(PLATFORM_ID)) && this.auth.isLoggedIn()) this.unread.start(inject(DestroyRef));
  }

  private logout(): void {
    this.auth.logout();
    this.router.navigate(['/home']);
  }
}
