import { TestBed } from '@angular/core/testing';
import { BmiCard } from './ui/bmi-card';
import { QuestsPage } from './pages/quests';
import { provideRouter } from '@angular/router';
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
  async function open(card: string | null, training = false): Promise<HTMLElement> {
    const current = {
      position: 1,
      title: 'Q',
      description: '',
      target: 30,
      progress: 0,
      startedAt: null,
      card,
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

  it('gives an example that adds up', async () => {
    const fixture = TestBed.createComponent(BmiCard);
    await fixture.whenStable();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain(`= ${(1.78 * 1.78).toFixed(2)}`);
    expect(text).toContain(`= ${(70 / 1.78 ** 2).toFixed(1)}`);
  });
});
