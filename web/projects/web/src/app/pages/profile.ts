import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService, Profile, ProfileTab, SocialApi, apiError } from '@erkek/shared';
import { MenuItem, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Menu } from 'primeng/menu';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Textarea } from 'primeng/textarea';
import { compactNumber, counted, displayName, joined } from '../core/format';
import { TPipe, TryTPipe, t, tryT } from '../core/i18n/i18n';
import { MemberLevel } from '../core/member-level.service';
import { SeoService } from '../core/seo.service';
import { reportUser } from '../core/report';
import { Avatar } from '../ui/avatar';
import { FeedList, FeedLoader } from '../ui/feed-list';
import { FollowButton } from '../ui/follow-button';
import { PageHeader } from '../ui/page-header';
import { MemberLevelBar } from '../ui/member-level-bar';
import { RichText } from '../ui/rich-text';

@Component({
  selector: 'app-profile',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    PageHeader,
    MemberLevelBar,
    Avatar,
    RichText,
    FeedList,
    FollowButton,
    Dialog,
    Button,
    InputText,
    Textarea,
    ProgressSpinner,
    Menu,
    TPipe,
    TryTPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (profile(); as p) {
      <app-page-header tone="profile" [back]="true" [title]="name(p)" [subtitle]="posts(p.postsCount)" />
      <div class="profile-banner"></div>
      <header class="profile-head">
        <div class="profile-avatar"><app-avatar [user]="p" [size]="134" [link]="false" /></div>
        <div class="profile-actions">
          @if (p.isMe) {
            <button type="button" class="pill-btn pill-outline" (click)="openEdit(p)">{{ 'Edit profile' | t }}</button>
          } @else {
            <button
              type="button"
              class="icon-btn profile-more"
              [attr.aria-label]="'More' | t"
              (click)="menu.toggle($event)"
            >
              <i class="pi pi-ellipsis-h"></i>
            </button>
            <p-menu #menu [model]="menuItems()" [popup]="true" appendTo="body" />
            <app-follow-button [following]="p.following" [busy]="followBusy()" (toggled)="toggleFollow(p)" />
          }
        </div>
        <h1 class="profile-name">{{ name(p) }}</h1>
        <div class="post-handle">
          &#64;{{ p.username }}
          @if (p.followsYou) {
            <span class="follows-you">{{ 'Follows you' | t }}</span>
          }
        </div>
        @if (p.isMe) {
          <!-- Only your own: how far others are with the quests stays private. -->
          <app-member-level class="profile-level" />
        }
        @if (p.bio) {
          <p class="profile-bio"><app-rich-text [text]="p.bio" /></p>
        }
        <div class="profile-meta muted">
          @if (p.location) {
            <span><i class="pi pi-map-marker"></i> {{ p.location }}</span>
          }
          @if (p.website) {
            <span
              ><i class="pi pi-link"></i>
              <a [href]="p.website" target="_blank" rel="noopener noreferrer nofollow">{{ host(p.website) }}</a></span
            >
          }
          <span><i class="pi pi-calendar"></i> {{ 'Joined {date}' | t: { date: joinedAt(p.createdAt) } }}</span>
        </div>
        <div class="profile-counts">
          <a [routerLink]="['/', p.username, 'following']"
            ><b>{{ count(p.followingCount) }}</b> <span class="muted">{{ 'Following' | t }}</span></a
          >
          <a [routerLink]="['/', p.username, 'followers']"
            ><b>{{ count(p.followersCount) }}</b> <span class="muted">{{ followers(p.followersCount) }}</span></a
          >
        </div>
      </header>
      <nav class="tabs tabs-bordered" role="tablist">
        <a role="tab" [routerLink]="['/', p.username]" [class.active]="activeTab() === 'posts'"
          ><span>{{ 'Posts' | t }}</span></a
        >
        <a role="tab" [routerLink]="['/', p.username, 'with_replies']" [class.active]="activeTab() === 'replies'"
          ><span>{{ 'Replies' | t }}</span></a
        >
        @if (p.isMe) {
          <a role="tab" [routerLink]="['/', p.username, 'likes']" [class.active]="activeTab() === 'likes'"
            ><span>{{ 'Likes' | t }}</span></a
          >
        }
      </nav>
      <app-feed [blog]="true" [loader]="loader()" [emptyTitle]="emptyTitle(p)" [emptyText]="emptyText(p)" />

      <p-dialog
        [(visible)]="editing"
        [modal]="true"
        [dismissableMask]="true"
        [draggable]="false"
        position="top"
        [header]="'Edit profile' | t"
        styleClass="edit-dialog"
      >
        <form class="stack" [formGroup]="form" (ngSubmit)="save()">
          <label>{{ 'Name' | t }} <input pInputText formControlName="name" maxlength="50" /></label>
          <label>{{ 'Bio' | t }} <textarea pTextarea formControlName="bio" maxlength="160" rows="3"></textarea></label>
          <label>{{ 'Location' | t }} <input pInputText formControlName="location" maxlength="30" /></label>
          <label
            >{{ 'Website' | t }} <input pInputText formControlName="website" maxlength="100" placeholder="example.com"
          /></label>
          @if (editError()) {
            <p class="error">{{ editError() | tryT }}</p>
          }
          <div class="row">
            <span class="spacer"></span><p-button type="submit" [label]="'Save' | t" [loading]="saving()" />
          </div>
        </form>
      </p-dialog>
    } @else if (missing()) {
      <app-page-header tone="profile" [back]="true" [title]="'Profile' | t" />
      <div class="profile-banner"></div>
      <div class="empty">
        <h2>{{ 'This account doesn’t exist' | t }}</h2>
        <p>{{ 'Try searching for another.' | t }}</p>
      </div>
    } @else {
      <app-page-header tone="profile" [back]="true" [title]="'Profile' | t" />
      <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
    }
  `,
})
export class ProfilePage {
  private readonly api = inject(SocialApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly member = inject(MemberLevel);
  private readonly fb = inject(FormBuilder).nonNullable;

  /** Route param and route data. */
  readonly username = input.required<string>();
  readonly tab = input<ProfileTab>('posts');

  protected readonly profile = signal<Profile | null>(null);
  protected readonly missing = signal(false);
  protected readonly followBusy = signal(false);
  protected readonly activeTab = computed(() => this.tab());
  protected readonly menuItems = computed<MenuItem[]>(() => {
    const username = this.profile()?.username ?? '';
    return [
      { label: t('Report @{name}', { name: username }), icon: 'pi pi-flag', command: () => reportUser(username) },
    ];
  });
  protected readonly loader = computed<FeedLoader>(() => {
    const username = this.username();
    const tab = this.tab();
    return (cursor) => this.api.userPosts(username, tab, cursor);
  });

  protected editing = false;
  protected readonly saving = signal(false);
  protected readonly editError = signal('');
  protected readonly form = this.fb.group({
    name: ['', Validators.maxLength(50)],
    bio: ['', Validators.maxLength(160)],
    location: ['', Validators.maxLength(30)],
    website: ['', Validators.maxLength(100)],
  });

  protected name = displayName;
  protected count = compactNumber;
  protected posts = (n: number) => counted('{n} post|{n} posts', n);
  protected followers = (n: number) => counted('Follower|Followers', n);
  protected joinedAt = joined;

  private readonly seo = inject(SeoService);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.seo.clear());
    effect(() => {
      const username = this.username();
      const tab = this.tab();
      this.profile.set(null);
      this.missing.set(false);
      this.api.profile(username).subscribe({
        next: (p) => {
          this.profile.set(p);
          if (p.isMe) this.member.refresh();
          this.describe(p, tab);
        },
        error: (err: HttpErrorResponse) => {
          if (err.status === 404) {
            this.missing.set(true);
            this.seo.notFound(t('Account not found'));
          } else this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
        },
      });
    });
  }

  private describe(p: Profile, tab: ProfileTab): void {
    const who = displayName(p);
    const path = `/${p.username}` + (tab === 'replies' ? '/with_replies' : '');
    this.seo.set({
      title: `${who} (@${p.username})` + (tab === 'replies' ? ` · ${t('Replies')}` : ''),
      description: p.bio || t('Stories by {name} on Erkek.', { name: who }),
      path,
      type: 'profile',
      jsonLd: {
        '@type': 'ProfilePage',
        dateCreated: p.createdAt,
        url: this.seo.absolute(path),
        mainEntity: {
          '@type': 'Person',
          name: who,
          alternateName: '@' + p.username,
          identifier: p.id,
          ...(p.bio ? { description: p.bio } : {}),
          ...(p.website ? { sameAs: [p.website] } : {}),
          interactionStatistic: [
            {
              '@type': 'InteractionCounter',
              interactionType: 'https://schema.org/FollowAction',
              userInteractionCount: p.followersCount,
            },
            {
              '@type': 'InteractionCounter',
              interactionType: 'https://schema.org/WriteAction',
              userInteractionCount: p.postsCount,
            },
          ],
        },
      },
    });
  }

  protected host(url: string): string {
    return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  }

  protected toggleFollow(p: Profile): void {
    this.followBusy.set(true);
    this.api.follow(p.username, !p.following).subscribe({
      next: (fresh) => {
        this.profile.set(fresh);
        this.followBusy.set(false);
      },
      error: (err) => {
        this.followBusy.set(false);
        this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
      },
    });
  }

  protected openEdit(p: Profile): void {
    this.form.setValue({ name: p.name, bio: p.bio, location: p.location, website: p.website });
    this.editError.set('');
    this.editing = true;
  }

  protected save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.api.updateMe(this.form.getRawValue()).subscribe({
      next: (u) => {
        this.auth.setUser(u);
        this.profile.update((p) =>
          p ? { ...p, name: u.name, bio: u.bio, location: u.location, website: u.website } : p,
        );
        this.saving.set(false);
        this.editing = false;
      },
      error: (err) => {
        this.saving.set(false);
        this.editError.set(apiError(err));
      },
    });
  }

  protected emptyTitle(p: Profile): string {
    const name = p.username;
    switch (this.tab()) {
      case 'likes':
        return t('You don’t have any likes yet');
      case 'replies':
        return p.isMe ? t('You haven’t replied yet') : t('@{name} hasn’t replied yet', { name });
      default:
        return p.isMe ? t('You haven’t posted yet') : t('@{name} hasn’t posted yet', { name });
    }
  }

  protected emptyText(p: Profile): string {
    if (this.tab() === 'likes')
      return t('Tap the heart on any post to show it some love. When you do, it’ll show up here.');
    return t(p.isMe ? 'When you post, it’ll show up here.' : 'When they do, their posts will show up here.');
  }
}
