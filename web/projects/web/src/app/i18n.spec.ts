import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ThemeService } from '@erkek/shared';
import { counted, joined, relativeTime } from './core/format';
import { BUSINESS_MESSAGES } from './core/i18n/business-messages';
import { COMMUNITY_MESSAGES } from './core/i18n/community-messages';
import { EXERCISE_MESSAGES } from './core/i18n/exercise-messages';
import { GUIDE_MESSAGES } from './core/i18n/guide-messages';
import { lang, plural, setLang, t, tryT } from './core/i18n/i18n';
import { MESSAGES } from './core/i18n/messages';
import { LevelPage } from './pages/level';
import { Preferences } from './ui/preferences';

describe('languages', () => {
  afterEach(() => setLang('en'));

  it('keeps placeholders and plural forms in every translation', () => {
    const names = (s: string) => [...new Set(s.match(/\{\w+\}/g))].sort();
    for (const [key, [ru, tr, ky]] of Object.entries({
      ...MESSAGES,
      ...BUSINESS_MESSAGES,
      ...COMMUNITY_MESSAGES,
      ...EXERCISE_MESSAGES,
      ...GUIDE_MESSAGES,
    })) {
      for (const text of [ru, tr, ky]) {
        expect(text.trim(), key).not.toBe('');
        for (const form of text.split('|')) expect(names(form), key).toEqual(names(key));
      }
      expect(ru.split('|').length, key).toBe(key.includes('|') ? 3 : 1);
    }
  });

  it('translates texts, plurals and API errors', () => {
    const posts = (n: number) => plural('{n} post|{n} posts', n);
    expect([1, 2].map(posts)).toEqual(['1 post', '2 posts']);
    expect(t('Following##button')).toBe('Following');
    setLang('ru');
    expect([1, 3, 5, 21].map(posts)).toEqual(['1 пост', '3 поста', '5 постов', '21 пост']);
    expect(counted('{n} post|{n} posts', 1234)).toBe('1,2 тыс. постов');
    expect(t('Quest {n}', { n: 2 })).toBe('Квест 2');
    expect(tryT('invalid email or password')).toBe('Неверная почта или пароль');
    expect(tryT('something new')).toBe('something new');
    setLang('tr');
    expect(posts(5)).toBe('5 gönderi');
  });

  it('formats dates', () => {
    const now = new Date('2026-12-06T12:00:00Z').getTime();
    setLang('ky');
    expect(relativeTime('2026-12-06T11:15:00Z', now)).toBe('45 мүн');
    expect(relativeTime('2026-12-01T12:00:00Z', now)).toBe('1-декабрь');
    expect(joined('2026-12-06T12:00:00Z')).toBe('2026-ж., декабрь');
  });

  it('switches the language by flag and the theme by the toggle', async () => {
    const fixture = TestBed.createComponent(Preferences);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.flag svg')).toHaveLength(4);

    el.querySelector<HTMLElement>('[aria-label="Кыргызча"]')!.click();
    await fixture.whenStable();
    expect(lang()).toBe('ky');
    expect(document.documentElement.lang).toBe('ky');
    expect(localStorage.getItem('erkek.lang')).toBe('ky');
    const toggle = el.querySelector<HTMLElement>('[role="switch"]')!;
    expect(toggle.getAttribute('aria-label')).toBe('Караңгы тема');

    const theme = TestBed.inject(ThemeService);
    theme.theme.set('dim');
    toggle.click();
    expect(theme.theme()).toBe('light');
    toggle.click();
    expect(theme.theme()).toBe('dim');
  });

  it('shows the level with the quests and exercises behind it', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(LevelPage);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/me/level').flush({
      level: 7,
      questsCompleted: 1,
      pushUps: 237,
      pushUpsPerLevel: 100,
      squats: 140,
      squatsPerLevel: 100,
      plankSeconds: 380,
      plankSecondsPerLevel: 300,
      pikePushUps: 60,
      pikePushUpsPerLevel: 50,
      handstandPushUps: 15,
      handstandPushUpsPerLevel: 25,
      sidePlankRaises: 30,
      sidePlankRaisesPerLevel: 100,
      neckCurls: 20,
      neckCurlsPerLevel: 100,
      neckExtensions: 40,
      neckExtensionsPerLevel: 100,
    });
    http.expectOne('/api/v1/me/quests').flush({
      completed: [{ position: 1, title: 'First', target: 10, completedAt: '2026-12-01T00:00:00Z' }],
      current: { position: 2, title: 'Second', description: '', target: 5, progress: 3, startedAt: null },
    });
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.level b')!.textContent).toBe('7');
    expect([...el.querySelectorAll('dd')].map((d) => d.textContent)).toEqual([
      '1',
      '13',
      '237',
      '140',
      '6:20',
      '60',
      '15',
      '30',
      '20',
      '40',
    ]);
    setLang('ru');
    await fixture.whenStable();
    expect(el.textContent).toContain('До уровня тела 8');
    expect(el.textContent).toContain('37 / 100');
    expect(el.textContent).toContain('40 / 100');
    expect(el.textContent).toContain('1:20 / 5:00');
    expect(el.textContent).toContain('10 / 50');
    expect(el.textContent).toContain('30 / 100');
    expect(el.textContent).toContain('Каждые 5 минут планки');
    expect(el.querySelector('a[href="/level-up/squats"]')).toBeTruthy();
  });
});
