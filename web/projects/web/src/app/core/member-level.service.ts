import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService, QuestPath, SocialApi } from '@erkek/shared';

/** The user's own level: every 1000 points of experience raise it, and only finished quests give them. */
@Injectable({ providedIn: 'root' })
export class MemberLevel {
  private readonly api = inject(SocialApi);
  private readonly auth = inject(AuthService);
  private readonly loaded = signal<{ userId: string; path: QuestPath } | null>(null);

  /** Null until it is loaded, and for anybody else who signs in afterwards. */
  readonly state = computed(() => {
    const l = this.loaded();
    if (!l || l.userId !== this.auth.user()?.id) return null;
    const { level, xp, xpPerLevel, relationshipsUnlocked } = l.path;
    return {
      relationshipsUnlocked,
      level,
      xp,
      next: level * xpPerLevel,
      percent: ((xp % xpPerLevel) / xpPerLevel) * 100,
    };
  });

  refresh(): void {
    const userId = this.auth.user()?.id;
    if (!userId) return;
    this.api.quests().subscribe({ next: (path) => this.loaded.set({ userId, path }), error: () => undefined });
  }
}
