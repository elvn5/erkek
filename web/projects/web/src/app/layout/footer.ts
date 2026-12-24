import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Logo } from '@erkek/shared';
import { CONTACT_EMAIL } from '../core/contact';

/** Site footer: contact address, About and the legal pages. */
@Component({
  selector: 'app-footer',
  imports: [RouterLink, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer>
      <div class="brand">
        <app-logo />
        <span>© {{ year }} Erkek</span>
      </div>
      <nav aria-label="Footer">
        <a routerLink="/about">About project</a>
        <a href="/privacy.html">Privacy Policy</a>
        <a href="/child-safety.html">Child safety</a>
      </nav>
      <address>
        Contact: <a href="mailto:{{ email }}">{{ email }}</a>
      </address>
    </footer>
  `,
  styles: `
    :host {
      display: block;
      margin-top: 48px;
      border-top: 1px solid var(--x-border);
    }
    footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 24px;
      max-width: 990px;
      margin: 0 auto;
      padding: 20px 16px;
      color: var(--x-muted);
      font-size: 14px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    app-logo {
      width: 26px;
      color: var(--x-text);
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 20px;
    }
    nav a {
      color: var(--x-text);
    }
    address {
      font-style: normal;
    }
  `,
})
export class Footer {
  protected readonly year = new Date().getFullYear();
  protected readonly email = CONTACT_EMAIL;
}
