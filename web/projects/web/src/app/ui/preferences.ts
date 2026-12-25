import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ThemeService } from '@erkek/shared';
import { LANGS, TPipe, lang, setLang } from '../core/i18n/i18n';
import { Flag } from './flag';

/** The light / dark switch and the language flags. */
@Component({
  selector: 'app-preferences',
  imports: [Flag, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="theme"
      role="switch"
      [attr.aria-checked]="theme.isDark()"
      [attr.aria-label]="'Dark theme' | t"
      [title]="'Dark theme' | t"
      (click)="theme.toggleDark()"
    >
      <i class="pi pi-sun" aria-hidden="true"></i>
      <i class="pi pi-moon" aria-hidden="true"></i>
    </button>
    <div class="flags" role="group" [attr.aria-label]="'Language' | t">
      @for (l of langs; track l.id) {
        <button
          type="button"
          class="flag"
          [attr.lang]="l.id"
          [attr.aria-label]="l.name"
          [attr.aria-pressed]="lang() === l.id"
          [title]="l.name"
          (click)="setLang(l.id)"
        >
          <app-flag [lang]="l.id" />
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    button {
      border: 0;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid var(--x-accent);
      outline-offset: 2px;
    }
    .theme {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-around;
      flex: none;
      width: 56px;
      height: 28px;
      padding: 0 2px;
      border-radius: 9999px;
      background: var(--x-border-strong);
      color: var(--x-text);
    }
    /* The knob lies under the icon of the theme that is on. */
    .theme::before {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 24px;
      height: 24px;
      border-radius: 9999px;
      background: var(--x-bg);
      transition: transform 0.2s;
    }
    .theme[aria-checked='true']::before {
      transform: translateX(28px);
    }
    .theme i {
      position: relative;
      width: 24px;
      font-size: 13px;
      text-align: center;
    }
    .flags {
      display: flex;
      gap: 8px;
    }
    .flag {
      display: block;
      width: 30px;
      height: 20px;
      padding: 0;
      border-radius: 4px;
      background: none;
      overflow: hidden;
      opacity: 0.55;
      transition: opacity 0.2s;
    }
    .flag:hover,
    .flag:focus-visible {
      opacity: 1;
    }
    .flag[aria-pressed='true'] {
      opacity: 1;
      box-shadow:
        0 0 0 2px var(--x-bg),
        0 0 0 4px var(--x-accent);
    }
    @media (prefers-reduced-motion: reduce) {
      .theme::before {
        transition: none;
      }
    }
  `,
})
export class Preferences {
  protected readonly theme = inject(ThemeService);
  protected readonly langs = LANGS;
  protected readonly lang = lang;
  protected readonly setLang = setLang;
}
