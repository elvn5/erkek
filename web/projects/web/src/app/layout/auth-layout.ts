import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Logo } from '@erkek/shared';
import { TPipe } from '../core/i18n/i18n';
import { Preferences } from '../ui/preferences';

/** Signed-out frame: the big mark on the left, the form on the right. */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Logo, Preferences, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth">
      <div class="auth-mark">
        <a routerLink="/home" [attr.aria-label]="'Erkek home' | t">
          <app-logo [stroke]="0.8" />
        </a>
      </div>
      <div class="auth-side">
        <h1 class="auth-title">{{ 'Say it short.' | t }}<br />{{ 'Say it here.' | t }}</h1>
        <h2 class="auth-sub">{{ 'Join Erkek.' | t }}</h2>
        <nav class="auth-tabs">
          <a routerLink="/login" routerLinkActive="active">{{ 'Sign in' | t }}</a>
          <a routerLink="/register" routerLinkActive="active">{{ 'Create account' | t }}</a>
        </nav>
        <router-outlet />
        <app-preferences class="auth-preferences" />
      </div>
    </div>
  `,
})
export class AuthLayout {}
