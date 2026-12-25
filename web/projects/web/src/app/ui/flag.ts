import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Lang } from '../core/i18n/i18n';

/** Flag of a language's country, drawn as SVG: Windows has no flag emoji. Decorative; label the control around it. */
@Component({
  selector: 'app-flag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (lang()) {
      @case ('ru') {
        <svg viewBox="0 0 30 20" aria-hidden="true">
          <path fill="#fff" d="M0 0h30v20H0z" />
          <path fill="#0039a6" d="M0 6.67h30V20H0z" />
          <path fill="#d52b1e" d="M0 13.33h30V20H0z" />
        </svg>
      }
      @case ('en') {
        <svg viewBox="0 0 60 40" aria-hidden="true">
          <path fill="#012169" d="M0 0h60v40H0z" />
          <path stroke="#fff" stroke-width="8" d="m0 0 60 40M60 0 0 40" />
          <path stroke="#c8102e" stroke-width="3" d="m0 0 60 40M60 0 0 40" />
          <path stroke="#fff" stroke-width="13" d="M30 0v40M0 20h60" />
          <path stroke="#c8102e" stroke-width="8" d="M30 0v40M0 20h60" />
        </svg>
      }
      @case ('tr') {
        <svg viewBox="0 0 30 20" aria-hidden="true">
          <path fill="#e30a17" d="M0 0h30v20H0z" />
          <circle cx="10" cy="10" r="5" fill="#fff" />
          <circle cx="11.25" cy="10" r="4" fill="#e30a17" />
          <path fill="#fff" d="m13.8 10 3.45 1.12-2.13-2.93v3.62l2.13-2.93z" />
        </svg>
      }
      @case ('ky') {
        <svg viewBox="-15 -10 30 20" aria-hidden="true">
          <path fill="#e8112d" d="M-15-10h30v20h-30z" />
          <!-- The sun: a ring of 40 rays around the disc with the tunduk. -->
          <circle r="5.1" fill="none" stroke="#ffef00" stroke-width="1.8" stroke-dasharray="0.5 0.301" />
          <circle r="3.8" fill="#ffef00" />
          <g fill="none" stroke="#e8112d" stroke-width="0.45">
            <circle r="2.6" />
            <path d="M-2.5-.7Q0 .5 2.5-.7M-2.5.7Q0-.5 2.5.7M-.7-2.5Q.5 0-.7 2.5M.7-2.5Q-.5 0 .7 2.5" />
          </g>
        </svg>
      }
    }
  `,
  styles: `
    :host,
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class Flag {
  readonly lang = input.required<Lang>();
}
