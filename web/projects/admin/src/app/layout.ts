import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@erkek/shared';
import { Button } from 'primeng/button';

@Component({
  selector: 'adm-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Button],
  template: `
    <div class="shell">
      <header class="sidebar">
        <span class="brand"><i class="pi pi-shield"></i> Erkek Admin</span>
        <nav class="nav" aria-label="Sections">
          @for (item of sections; track item.link) {
            <a
              [routerLink]="item.link"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              [routerLinkActiveOptions]="{ exact: item.link === '/' }"
            >
              <i [class]="item.icon"></i> {{ item.label }}
            </a>
          }
        </nav>
        <div class="me">
          <span class="muted email" [title]="auth.user()?.email ?? ''">{{ auth.user()?.email }}</span>
          <p-button
            icon="pi pi-sign-out"
            severity="secondary"
            [text]="true"
            [rounded]="true"
            ariaLabel="Sign out"
            title="Sign out"
            (onClick)="logout()"
          />
        </div>
      </header>
      <main class="content">
        <router-outlet />
      </main>
    </div>
  `,
})
export class Layout {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly sections = [
    { label: 'Dashboard', icon: 'pi pi-chart-bar', link: '/' },
    { label: 'Users', icon: 'pi pi-users', link: '/users' },
    { label: 'Posts', icon: 'pi pi-file-edit', link: '/posts' },
  ];

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
