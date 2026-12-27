import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService, SocialApi } from '@erkek/shared';
import { of } from 'rxjs';
import { MemberLevel } from './core/member-level.service';
import { MemberLevelBar } from './ui/member-level-bar';

describe('the level of the member', () => {
  it('shows the experience towards the next level, to its owner only', async () => {
    const user = signal<{ id: string } | null>({ id: 'a' });
    const path = { completed: [], current: null, level: 2, xp: 1500, xpPerLevel: 1000 };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user } },
        { provide: SocialApi, useValue: { quests: () => of(path) } },
      ],
    });
    const fixture = TestBed.createComponent(MemberLevelBar);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toBe('');

    TestBed.inject(MemberLevel).refresh();
    await fixture.whenStable();
    expect(el.textContent).toContain('Level 2');
    expect(el.textContent).toContain('1500 of 2000 XP');
    expect(el.querySelector<HTMLElement>('.bar > span')!.style.width).toBe('50%');

    // Somebody else signs in: the level of the one before is not theirs.
    user.set({ id: 'b' });
    await fixture.whenStable();
    expect(el.textContent).toBe('');
  });
});
