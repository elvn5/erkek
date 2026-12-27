import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TPipe } from '../core/i18n/i18n';

/** Each section has its own colour for the title, see --tone-… in styles.css. */
export type Tone =
  | 'nutrition'
  | 'body'
  | 'business'
  | 'quests'
  | 'community'
  | 'relationships'
  | 'notifications'
  | 'settings'
  | 'profile'
  | 'stories'
  | 'about';

/** Sticky, translucent column header: optional back arrow, title, subtitle and projected tabs. */
@Component({
  selector: 'app-page-header',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div class="page-header-row">
        @if (back()) {
          <button type="button" class="icon-btn" [attr.aria-label]="'Back' | t" (click)="goBack()">
            <i class="pi pi-arrow-left"></i>
          </button>
        }
        <div class="grow">
          <h2 class="page-title" [style.color]="'var(--tone-' + tone() + ')'">{{ title() }}</h2>
          @if (subtitle()) {
            <div class="page-header-sub">{{ subtitle() }}</div>
          }
        </div>
        <ng-content select="[actions]" />
      </div>
      <ng-content />
    </header>
  `,
})
export class PageHeader {
  private readonly location = inject(Location);
  readonly title = input('');
  readonly subtitle = input('');
  readonly back = input(false);
  readonly tone = input<Tone>('stories');

  protected goBack(): void {
    if (history.length > 1) this.location.back();
    else window.location.assign('/home');
  }
}
