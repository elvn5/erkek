import { TestBed } from '@angular/core/testing';
import { BmiCard } from './ui/bmi-card';
import { GuidePage } from './pages/guide';
import { QuestsPage } from './pages/quests';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { SocialApi } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { QuestMap } from './ui/quest-map';
import { Component, input } from '@angular/core';

/** The map draws on a canvas, which the tests do not have. */
@Component({ selector: 'app-quest-map', template: '<ng-content />' })
class PlainMap {
  readonly path = input();
}

describe('the current quest', () => {
  async function open(
    card: string | null,
    training = false,
    section: string | null = null,
    bmiAbove: number | null = null,
  ): Promise<HTMLElement> {
    const current = {
      position: 1,
      title: 'Q',
      description: '',
      target: 30,
      progress: 0,
      startedAt: null,
      card,
      section,
      bmiAbove,
      training,
    };
    TestBed.overrideComponent(QuestsPage, { remove: { imports: [QuestMap] }, add: { imports: [PlainMap] } });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        { provide: SocialApi, useValue: { quests: () => of({ completed: [], current }) } },
      ],
    });
    const fixture = TestBed.createComponent(QuestsPage);
    await fixture.whenStable();
    return fixture.nativeElement;
  }

  it('is the body mass index for the quest that has it', async () => {
    expect((await open('bmi')).querySelector('app-bmi-card button')?.textContent).toContain('body mass index');
  });

  it('is missing without one, or with one this version does not know', async () => {
    expect((await open('later')).querySelector('app-bmi-card')).toBeNull();
  });

  it('leads to the training when that counts the quest, and is marked by hand otherwise', async () => {
    const training = await open(null, true);
    expect(training.querySelector('.quest-step')?.getAttribute('href')).toBe('/level-up');
    TestBed.resetTestingModule();
    const byHand = await open(null);
    expect(byHand.querySelector('.quest-step')?.textContent).toContain('Mark one done');
  });

  it('leads to its section, unless this version does not know it', async () => {
    const link = async (section: string | null) => {
      TestBed.resetTestingModule();
      return (await open(null, false, section)).querySelector('.quest-section')?.getAttribute('href');
    };
    expect(await link('business')).toBe('/business');
    expect(await link('nutrition')).toBe('/nutrition');
    expect(await link('later')).toBeUndefined();
    expect(await link(null)).toBeUndefined();
  });

  it('is shown in its own section only', async () => {
    const quest = async (guide: string) => {
      const current = { position: 1, title: 'Eat', target: 14, progress: 3, section: 'nutrition' };
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: ActivatedRoute, useValue: { snapshot: { data: { guide } } } },
          MessageService,
          {
            provide: SocialApi,
            useValue: { quests: () => of({ completed: [], current }), measurement: () => of({ measurement: null }) },
          },
        ],
      });
      const fixture = TestBed.createComponent(GuidePage);
      await fixture.whenStable();
      return fixture.nativeElement as HTMLElement;
    };
    const nutrition = await quest('nutrition');
    expect(nutrition.querySelector('.quest')?.textContent).toContain('3 / 14');
    expect(nutrition.querySelector('app-bmi-card')).toBeTruthy();
    const business = await quest('business');
    expect(business.querySelector('.quest')).toBeNull();
    // The quest counts the steps, numbered through both lists.
    expect(business.querySelectorAll('ol li').length).toBe(10);
    expect(business.querySelectorAll('ol')[1].getAttribute('start')).toBe('6');
  });

  it('waits for the body mass index when that completes it', async () => {
    TestBed.resetTestingModule();
    const step = (await open('bmi', false, 'nutrition', 20)).querySelector('.quest-step');
    expect(step?.getAttribute('href')).toBe('/nutrition');
    expect(step?.textContent).toContain('Enter your index');
  });

  it('is completed by the form at the end of the section', async () => {
    const current = { position: 1, title: 'Eat', target: 1, progress: 0, section: 'nutrition', bmiAbove: 20 };
    const sent: number[][] = [];
    const toast = { add: vi.fn() };
    localStorage.removeItem('erkek.products');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MessageService, useValue: toast },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { guide: 'nutrition' } } } },
        {
          provide: SocialApi,
          useValue: {
            quests: () => of({ completed: [], current }),
            measurement: () => of({ measurement: { bmi: 19.5, weight: 62 } }),
            addMeasurement: (bmi: number, weight: number) => {
              sent.push([bmi, weight]);
              return of({ measurement: { bmi, weight }, quests: { completed: [current], current: null } });
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(GuidePage);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.body')!.lastElementChild!.tagName).toBe('APP-BMI-FORM');
    const bmi = el.querySelector<HTMLInputElement>('input[name=bmi]')!;
    const button = el.querySelector<HTMLButtonElement>('app-bmi-form button')!;
    expect(bmi.value).toBe('19.5');
    const type = async (text: string) => {
      bmi.value = text;
      bmi.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    await type('abc');
    expect(button.disabled).toBe(true);
    await type('20,1');
    button.click();
    await fixture.whenStable();
    expect(sent).toEqual([[20.1, 62]]);
    expect(toast.add.mock.calls[0][0].summary).toBe('Quest complete!');
    expect(el.querySelector('.quest')).toBeNull();

    // What is ticked is still there on the next visit, but not the next day.
    el.querySelector<HTMLInputElement>('app-product-checklist input')!.click();
    await fixture.whenStable();
    const ticked = async () => {
      const again = TestBed.createComponent(GuidePage);
      await again.whenStable();
      return again.nativeElement.querySelectorAll('app-product-checklist input:checked').length;
    };
    expect(await ticked()).toBe(1);
    localStorage.setItem('erkek.products', JSON.stringify({ day: 'yesterday', ticked: [0] }));
    expect(await ticked()).toBe(0);
  });

  it('gives an example that adds up', async () => {
    const fixture = TestBed.createComponent(BmiCard);
    await fixture.whenStable();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain(`= ${(1.78 * 1.78).toFixed(2)}`);
    expect(text).toContain(`= ${(70 / 1.78 ** 2).toFixed(1)}`);
  });
});
