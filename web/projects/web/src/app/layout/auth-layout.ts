import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Logo } from '@erkek/shared';

/** Signed-out frame: the big mark on the left, the form on the right. */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth">
      <div class="auth-mark">
        <a routerLink="/home" aria-label="Erkek home">
          <app-logo [stroke]="0.8" />
        </a>
      </div>
      <div class="auth-side">
        <h1 class="auth-title">Say it short.<br />Say it here.</h1>
        <h2 class="auth-sub">Join Erkek.</h2>
        <nav class="auth-tabs">
          <a routerLink="/login" routerLinkActive="active">Sign in</a>
          <a routerLink="/register" routerLinkActive="active">Create account</a>
        </nav>
        <router-outlet />
      </div>
    </div>
  `,
})
export class AuthLayout {}
