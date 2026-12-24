import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, PLATFORM_ID, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@erkek/shared';
import { MenuItem } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { filter, map } from 'rxjs';
import { displayName } from '../core/format';
import { UnreadService } from '../core/unread.service';
import { Avatar } from '../ui/avatar';
import { ComposeDialog } from '../ui/compose-dialog';

/** App frame: a sticky top bar (logo left; notifications and the profile menu, or a sign-in icon, right) and the page column. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Avatar, Menu, ComposeDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <a routerLink="/home" class="topbar-logo" aria-label="Erkek home">
        <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
          <path
            fill="currentColor"
            d="M22.6 6.4C20.8 5.2 18.6 4.6 16.2 4.6c-5 0-8.6 2.7-8.6 6.7 0 3.6 2.6 5.3 7.3 6.4l2.3.5c2.8.6 3.9 1.4 3.9 2.9 0 1.8-1.9 3-4.8 3-3 0-5.4-1.2-7.2-3.2l-2.6 3c2.2 2.4 5.6 3.8 9.6 3.8 5.6 0 9.2-2.8 9.2-7.1 0-3.6-2.4-5.5-7.4-6.5l-2.4-.5c-2.4-.5-3.4-1.2-3.4-2.5 0-1.6 1.6-2.6 4-2.6 2 0 3.7.6 5.3 1.8z"
          />
        </svg>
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
      { label: 'History', icon: 'pi pi-history', routerLink: '/history' },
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
