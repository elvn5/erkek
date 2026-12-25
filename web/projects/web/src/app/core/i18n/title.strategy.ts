import { Injectable, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { Message } from './messages';
import { t } from './i18n';

/** Route titles are messages: shows them in the current language, followed by the site's name. */
@Injectable()
export class TranslatedTitle extends TitleStrategy {
  private readonly title = inject(Title);
  private message: Message | null = null;
  private shown = '';

  constructor() {
    super();
    effect(() => {
      const next = this.format();
      // A page may have set a title of its own since (SeoService): that one stays.
      if (next && this.title.getTitle() === this.shown) this.show(next);
    });
  }

  override updateTitle(state: RouterStateSnapshot): void {
    this.message = (this.buildTitle(state) as Message | undefined) ?? null;
    const next = this.format();
    if (next) this.show(next);
  }

  private format(): string {
    const text = t(this.message ?? 'Home');
    return this.message ? `${text} · Erkek` : '';
  }

  private show(title: string): void {
    this.shown = title;
    this.title.setTitle(title);
  }
}
