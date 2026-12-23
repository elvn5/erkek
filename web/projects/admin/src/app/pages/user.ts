import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminUpdateUserRequest, AdminUser, AuthService, apiError } from '@erkek/shared';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { of } from 'rxjs';
import { AdminApi } from '../admin-api';
import { AskService } from '../ask.service';
import { dateTime } from '../format';
import { LoadError } from '../ui/load-error';
import { UserActions } from './user-actions';
import { UserProgress } from './user-progress';

/** /users/new creates a user; /users/:id shows and edits one, with their quest progress. */
@Component({
  selector: 'adm-user',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Button,
    InputText,
    Message,
    Password,
    Select,
    Skeleton,
    Textarea,
    ToggleSwitch,
    LoadError,
    UserProgress,
  ],
  template: `
    <a routerLink="/users" class="back"><i class="pi pi-arrow-left"></i> Users</a>
    <div class="page-head">
      <h1 class="page-title">
        {{ id() ? saved()?.name || saved()?.username || 'User' : 'New user' }}
      </h1>
      @if (saved(); as u) {
        <p-button
          label="Delete"
          icon="pi pi-trash"
          severity="danger"
          [outlined]="true"
          [disabled]="isMe()"
          (onClick)="remove(u)"
        />
      }
    </div>

    @if (user.error()) {
      <adm-load-error [error]="user.error()" (retry)="user.reload()" />
    } @else if (id() && !saved()) {
      <p-skeleton height="420px" borderRadius="12px" aria-busy="true" aria-label="Loading" />
    } @else {
      @if (saved(); as u) {
        <p class="muted facts">
          Joined {{ dateTime(u.createdAt) }} ·
          {{ u.lastActiveAt ? 'last active ' + dateTime(u.lastActiveAt) : 'no recent sign-ins' }} · {{ u.postsCount }}
          {{ u.postsCount === 1 ? 'post' : 'posts' }} ·
          {{ u.telegramChatId ? 'Telegram linked' : 'no Telegram' }}
        </p>
      }
      <form class="panel form" [formGroup]="form" (ngSubmit)="save()">
        <div class="field">
          <label for="email">Email</label>
          <input pInputText id="email" type="email" formControlName="email" autocomplete="off" [readonly]="isMe()" />
          @if (isMe()) {
            <small class="muted">The panel signs in to this account, so its email and role can't be changed.</small>
          } @else if (invalid('email')) {
            <small class="error">Enter a valid email.</small>
          }
        </div>
        <div class="field">
          <label for="password">{{ id() ? 'New password' : 'Password' }}</label>
          <p-password
            inputId="password"
            formControlName="password"
            autocomplete="new-password"
            [feedback]="false"
            [toggleMask]="true"
            [fluid]="true"
          />
          @if (invalid('password')) {
            <small class="error">Use 8 to 72 characters.</small>
          } @else if (isMe()) {
            <small class="muted">If ADMIN_PASSWORD is set on the server, it takes over again on the next deploy.</small>
          } @else if (id()) {
            <small class="muted">Leave empty to keep the current one. A new password signs the user out.</small>
          }
        </div>
        <div class="field">
          <label for="username">Username</label>
          <input pInputText id="username" formControlName="username" autocomplete="off" />
          @if (invalid('username')) {
            <small class="error">Use 3 to 15 letters, digits or _.</small>
          } @else if (!id()) {
            <small class="muted">Leave empty to derive it from the email.</small>
          }
        </div>
        <div class="field">
          <label for="name">Name</label>
          <input pInputText id="name" formControlName="name" autocomplete="off" maxlength="100" />
        </div>
        <div class="field wide">
          <label for="bio">Bio</label>
          <textarea pTextarea id="bio" formControlName="bio" rows="2" maxlength="160"></textarea>
        </div>
        <div class="field">
          <label for="location">Location</label>
          <input pInputText id="location" formControlName="location" autocomplete="off" maxlength="30" />
        </div>
        <div class="field">
          <label for="website">Website</label>
          <input pInputText id="website" formControlName="website" autocomplete="off" maxlength="100" />
        </div>
        <div class="field">
          <label for="role">Role</label>
          <p-select inputId="role" formControlName="role" [options]="roles" [fluid]="true" appendTo="body" />
        </div>
        <div class="field">
          <label for="verified">Email confirmed</label>
          <p-toggleswitch inputId="verified" formControlName="emailVerified" />
        </div>
        @if (error()) {
          <p-message class="wide" severity="error">{{ error() }}</p-message>
        }
        <div class="wide form-actions">
          <p-button
            type="submit"
            [label]="id() ? 'Save' : 'Create user'"
            [loading]="busy()"
            [disabled]="form.invalid || !changed()"
          />
        </div>
      </form>
      @if (id()) {
        <adm-user-progress [userId]="id()" />
      }
    }
  `,
})
export class UserPage {
  private readonly api = inject(AdminApi);
  private readonly auth = inject(AuthService);
  private readonly ask = inject(AskService);
  private readonly actions = inject(UserActions);
  private readonly router = inject(Router);

  /** Empty on /users/new. */
  readonly id = input('', { transform: (v: string | undefined) => v ?? '' });

  protected readonly roles = ['user', 'admin'];
  protected readonly dateTime = dateTime;
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly user = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => (id ? this.api.user(id) : of(undefined)),
  });
  protected readonly saved = computed(() => (this.user.hasValue() ? this.user.value() : undefined));
  protected readonly isMe = computed(() => !!this.id() && this.id() === this.auth.user()?.id);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.minLength(8), Validators.maxLength(72)]],
    username: ['', Validators.pattern(/^[A-Za-z0-9_]{3,15}$/)],
    name: ['', Validators.maxLength(100)],
    bio: ['', Validators.maxLength(160)],
    location: ['', Validators.maxLength(30)],
    website: ['', Validators.maxLength(100)],
    role: ['user' as AdminUser['role']],
    emailVerified: [false],
  });
  private readonly formEvents = toSignal(this.form.events);
  protected readonly changed = computed(() => {
    this.formEvents();
    return this.form.dirty;
  });

  constructor() {
    effect(() => {
      const u = this.saved();
      if (u) this.fill(u);
    });
    effect(() => {
      const { password, username, role } = this.form.controls;
      if (this.id()) username.addValidators(Validators.required);
      else password.addValidators(Validators.required);
      username.updateValueAndValidity();
      password.updateValueAndValidity();
      if (this.isMe()) role.disable();
    });
  }

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[name];
    return c.invalid && c.touched;
  }

  protected save(): void {
    if (this.form.invalid || this.busy()) return;
    const id = this.id();
    this.busy.set(true);
    this.error.set('');
    const { email, password } = this.form.getRawValue();
    const request = id
      ? this.api.updateUser(id, this.changes())
      : this.api.createUser({ ...this.changes(), email, password });
    request.subscribe({
      next: (u) => {
        this.busy.set(false);
        this.ask.success(id ? 'Changes saved' : `@${u.username} was created`);
        if (id) this.user.set(u);
        else this.router.navigate(['/users', u.id], { replaceUrl: true });
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiError(e));
      },
    });
  }

  protected remove(u: AdminUser): void {
    this.actions.delete(u, () => this.router.navigate(['/users']));
  }

  private fill(u: AdminUser): void {
    this.form.reset({
      email: u.email,
      password: '',
      username: u.username,
      name: u.name,
      bio: u.bio,
      location: u.location,
      website: u.website,
      role: u.role,
      emailVerified: !!u.emailVerifiedAt,
    });
  }

  /** Only what was edited, so fields the user changed meanwhile are not overwritten. */
  private changes(): AdminUpdateUserRequest {
    const edited = Object.entries(this.form.controls).filter(([, c]) => c.dirty);
    const patch: AdminUpdateUserRequest = Object.fromEntries(edited.map(([name, c]) => [name, c.value]));
    if (!patch.password) delete patch.password;
    if (!patch.username) delete patch.username;
    return patch;
  }
}
