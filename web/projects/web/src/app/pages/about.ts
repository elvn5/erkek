import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject } from '@angular/core';
import { CONTACT_EMAIL } from '../core/contact';
import { TPipe, t } from '../core/i18n/i18n';
import { SeoService } from '../core/seo.service';
import { PageHeader } from '../ui/page-header';

@Component({
  selector: 'app-about',
  imports: [PageHeader, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header tone="about" [title]="'About project' | t" />
    <article class="about">
      <h1 class="sr-only">{{ 'About Erkek' | t }}</h1>
      <p>
        {{
          'Erkek is a community for men who want to feel confident with women: to start a conversation, ask someone out and build a relationship.'
            | t
        }}
      </p>
      <h2>{{ 'Stories' | t }}</h2>
      <p>
        {{ 'Members write about their own experience: what worked, what did not, and what they learned from it.' | t }}
      </p>
      <h2>{{ 'Quests' | t }}</h2>
      <p>
        {{
          'Advice helps only when you use it. Quests are practical tasks that open one after another, so there is always one clear next step.'
            | t
        }}
      </p>
      <h2>{{ 'Community' | t }}</h2>
      <p>{{ 'Follow people whose stories help you, reply to them and share your own progress.' | t }}</p>
      <h2>{{ 'Contact' | t }}</h2>
      <p>
        {{ 'Questions, ideas or a problem to report? Write to' | t }} <a href="mailto:{{ email }}">{{ email }}</a>.
      </p>
    </article>
  `,
})
export class AboutPage {
  protected readonly email = CONTACT_EMAIL;

  constructor() {
    const seo = inject(SeoService);
    effect(() =>
      seo.set({
        title: t('About project'),
        description: t('Erkek is a community for men: stories from real experience and practical quests.'),
        path: '/about',
      }),
    );
    inject(DestroyRef).onDestroy(() => seo.clear());
  }
}
