import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { CONTACT_EMAIL } from '../core/contact';
import { SeoService } from '../core/seo.service';
import { PageHeader } from '../ui/page-header';

@Component({
  selector: 'app-about',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header title="About project" />
    <article class="about">
      <h1 class="sr-only">About Erkek</h1>
      <p>
        Erkek is a community for men who want to feel confident with women: to start a conversation, ask someone out and
        build a relationship.
      </p>
      <h2>Stories</h2>
      <p>Members write about their own experience: what worked, what did not, and what they learned from it.</p>
      <h2>Quests</h2>
      <p>
        Advice helps only when you use it. Quests are practical tasks that open one after another, so there is always
        one clear next step.
      </p>
      <h2>Community</h2>
      <p>Follow people whose stories help you, reply to them and share your own progress.</p>
      <h2>Contact</h2>
      <p>
        Questions, ideas or a problem to report? Write to <a href="mailto:{{ email }}">{{ email }}</a>.
      </p>
    </article>
  `,
})
export class AboutPage {
  protected readonly email = CONTACT_EMAIL;

  constructor() {
    const seo = inject(SeoService);
    seo.set({
      title: 'About project',
      description: 'Erkek is a community for men: stories from real experience and practical quests.',
      path: '/about',
    });
    inject(DestroyRef).onDestroy(() => seo.clear());
  }
}
