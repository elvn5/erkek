import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '@erkek/shared';
import { MenuItem } from 'primeng/api';
import { Avatar } from 'primeng/avatar';
import { Button } from 'primeng/button';
import { Drawer } from 'primeng/drawer';
import { Menu } from 'primeng/menu';
import { AdminApi } from './admin-api';

@Component({
  selector: 'adm-layout',
  imports: [RouterOutlet, NgTemplateOutlet, Menu, Button, Drawer, Avatar],
  template: `
    <ng-template #nav>
      <div class="brand"><i class="pi pi-shield"></i> Erkek Admin</div>
      <p-menu [model]="items()" styleClass="adm-menu" (click)="drawerOpen.set(false)" />
      <span class="spacer"></span>
      <div class="me">
        <p-avatar [label]="initial()" shape="circle" />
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
    </ng-template>

    <div class="shell">
      <header class="topbar">
        <p-button
          icon="pi pi-bars"
          [text]="true"
          severity="secondary"
          ariaLabel="Menu"
          (onClick)="drawerOpen.set(true)"
        />
        <span class="brand"><i class="pi pi-shield"></i> Erkek Admin</span>
      </header>
      <nav class="sidebar">
        <ng-container [ngTemplateOutlet]="nav" />
      </nav>
      <main class="content">
        <router-outlet />
      </main>
    </div>
    <!-- Outside the grid: its host element would otherwise take a grid cell. -->
    <p-drawer [visible]="drawerOpen()" (visibleChange)="drawerOpen.set($event)">
      <div class="sidebar in-drawer">
        <ng-container [ngTemplateOutlet]="nav" />
      </div>
    </p-drawer>
  `,
})
export class Layout {
  protected readonly api = inject(AdminApi);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly drawerOpen = signal(false);

  readonly initial = computed(() => (this.auth.user()?.email ?? '?').charAt(0).toUpperCase());

  readonly items = computed<MenuItem[]>(() => [
    {
      label: 'Overview',
      items: [
        { label: 'Dashboard', icon: 'pi pi-chart-bar', routerLink: '/', routerLinkActiveOptions: { exact: true } },
      ],
    },
    {
      label: 'Tables',
      items: this.api.tables().map((t) => ({
        label: t.name,
        icon: t.primaryKey ? 'pi pi-table' : 'pi pi-lock',
        routerLink: ['/tables', t.name],
      })),
    },
  ]);

  constructor() {
    this.api.loadTables().subscribe();
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
