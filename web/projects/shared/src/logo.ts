import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The Erkek mark, in the current text colour and as wide as its container. The same path is in
 * web/public/logo.svg, both favicons and the mobile app (ErkekLogo.kt, ic_launcher_foreground.xml).
 */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M7.78 11.78L17.5 5.74L21.14 10.66L13.06 26.26L8.18 23.5zM7.78 11.78L2.02 7.94L2.3 15.7M17.5 5.74L17.1 7.78M21.14 10.66L29.98 8.1L25.26 17.58L22.22 20.5"
        fill="none"
        stroke="currentColor"
        [attr.stroke-width]="stroke()"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `,
  styles: `
    :host,
    svg {
      display: block;
    }
    svg {
      width: 100%;
      height: auto;
    }
  `,
})
export class Logo {
  /** Line width in 1/32 of the logo's size; large logos look better thinner. */
  readonly stroke = input(1.4);
}
