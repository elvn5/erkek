import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from '@erkek/shared';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Toast } from 'primeng/toast';

@Component({
  selector: 'adm-root',
  imports: [RouterOutlet, Toast, ConfirmDialog],
  template: `
    <router-outlet />
    <p-toast position="top-right" />
    <p-confirmdialog [style]="{ width: 'min(440px, 92vw)' }" />
  `,
})
export class App {
  // Same display theme as the site (light / dim / lights out, accent colour).
  protected readonly theme = inject(ThemeService);
}
