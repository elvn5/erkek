import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService, Logo } from '@erkek/shared';
import { MenuItem } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { filter, map } from 'rxjs';
import { CommunityService } from '../core/community.service';
import { displayName } from '../core/format';
import { TPipe, t } from '../core/i18n/i18n';
import { MemberLevel } from '../core/member-level.service';
import { LiveNotifications } from '../core/live-notifications.service';
import { Avatar } from '../ui/avatar';
import { ComposeDialog } from '../ui/compose-dialog';
import { MemberLevelBar } from '../ui/member-level-bar';
import { Preferences } from '../ui/preferences';
import { Footer } from './footer';

/** App frame: a sticky top bar (logo left; notifications and the profile menu, or a sign-in icon, right) and the page column, with the footer below. */
@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Avatar,
    Menu,
    ComposeDialog,
    Footer,
    Logo,
    MemberLevelBar,
    Preferences,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <a routerLink="/home" class="topbar-logo" [attr.aria-label]="'Erkek home' | t">
        <app-logo />
      </a>
      <span class="spacer"></span>
      @if (!auth.user()) {
        <a
          class="topbar-btn"
          routerLink="/login"
          [queryParams]="{ returnUrl: url() }"
          [attr.aria-label]="'Sign in' | t"
          [title]="'Sign in' | t"
        >
          <i class="pi pi-sign-in" aria-hidden="true"></i>
        </a>
      } @else {
        <a class="pill-btn pill-accent topbar-write" routerLink="/write" [attr.aria-label]="'Write a story' | t">
          <i class="pi pi-pen-to-square" aria-hidden="true"></i
          ><span class="topbar-write-label">{{ 'Write' | t }}</span>
        </a>
        @if (community.unlocked()) {
          <a
            routerLink="/community"
            routerLinkActive="active"
            class="topbar-btn"
            [class.topbar-alert]="community.waiting() > 0"
            [attr.aria-label]="
              community.waiting() > 0 ? ('Community, {n} new' | t: { n: community.waiting() }) : ('Community' | t)
            "
          >
            <i class="pi pi-comments"></i>
          </a>
        }
        <a
          routerLink="/notifications"
          routerLinkActive="active"
          class="topbar-btn"
          [attr.aria-label]="
            live.count() > 0 ? ('Notifications, {n} unread' | t: { n: live.count() }) : ('Notifications' | t)
          "
        >
          <i class="pi pi-bell"></i>
          @if (live.count() > 0) {
            <span class="topbar-dot"></span>
          }
        </a>
      }
      @if (auth.user(); as me) {
        <button
          type="button"
          class="topbar-avatar"
          (click)="member.refresh(); profile.toggle($event)"
          [attr.aria-label]="'Profile menu' | t"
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
              <app-member-level class="profile-menu-level" />
            </a>
          </ng-template>
          <ng-template #end>
            <app-preferences class="profile-menu-end" />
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
  protected readonly live = inject(LiveNotifications);
  protected readonly community = inject(CommunityService);
  protected readonly member = inject(MemberLevel);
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
    const unread = this.live.count();
    const waiting = this.community.waiting();
    return [
      {
        label: t('Notifications'),
        icon: 'pi pi-bell',
        routerLink: '/notifications',
        badge: unread > 0 ? (unread > 99 ? '99+' : String(unread)) : undefined,
      },
      { label: t('Nutrition'), icon: 'pi icon-meal', routerLink: '/nutrition' },
      { label: t('Body level-up'), icon: 'pi pi-chart-line', routerLink: '/level-up' },
      { label: t('Business'), icon: 'pi pi-briefcase', routerLink: '/business' },
      {
        label: t('Relationships'),
        icon: this.member.state()?.relationshipsUnlocked ? 'pi pi-heart' : 'pi pi-lock',
        routerLink: '/relationships',
      },
      { label: t('Quests'), icon: 'pi pi-map', routerLink: '/quests' },
      {
        label: t('Community'),
        icon: this.community.unlocked() ? 'pi pi-comments' : 'pi pi-lock',
        routerLink: '/community',
        badge: waiting > 0 ? (waiting > 99 ? '99+' : String(waiting)) : undefined,
      },
      { label: t('Settings'), icon: 'pi pi-cog', routerLink: '/settings' },
      { separator: true },
      { label: t('Log out'), icon: 'pi pi-sign-out', command: () => this.logout() },
    ];
  });

  constructor() {
    // In the browser only: the server renders signed out. Signing out, in another tab too, disconnects.
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const userId = computed(() => this.auth.user()?.id);
    effect((onCleanup) => {
      if (userId()) onCleanup(untracked(() => this.live.connect()));
    });
    this.member.refresh();
    // The community is polled.
    if (this.auth.isLoggedIn()) this.community.start(inject(DestroyRef));
  }

  private logout(): void {
    this.auth.logout();
    this.router.navigate(['/home']);
  }
}
