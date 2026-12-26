import { Injectable, inject, signal } from '@angular/core';
import { Niche, NicheRecord, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { Observable } from 'rxjs';
import { tryT } from './i18n/i18n';

/** The user's niches and records while the "Business" section is open. */
@Injectable()
export class BusinessStore {
  private readonly api = inject(SocialApi);
  private readonly toast = inject(MessageService);

  readonly niches = signal<Niche[]>([]);
  readonly records = signal<NicheRecord[]>([]);
  readonly loaded = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  /** The niche open in the calculator, null for a new one. */
  readonly editing = signal<string | null>(null);

  load(): void {
    this.error.set('');
    this.api.business().subscribe({
      next: ({ niches, records }) => {
        this.niches.set(niches);
        this.records.set(records);
        this.loaded.set(true);
      },
      error: (err) => this.error.set(apiError(err)),
    });
  }

  saveNiche(niche: Niche, done?: () => void): void {
    this.send(this.api.putNiche(niche), (saved) => {
      this.niches.update((all) =>
        all.some((n) => n.id === saved.id) ? all.map((n) => (n.id === saved.id ? saved : n)) : [...all, saved],
      );
      done?.();
    });
  }

  removeNiche(id: string): void {
    this.send(this.api.deleteNiche(id), () => {
      this.niches.update((all) => all.filter((n) => n.id !== id));
      this.records.update((all) => all.filter((r) => r.nicheId !== id));
      if (this.editing() === id) this.editing.set(null);
    });
  }

  saveRecord(record: NicheRecord, done?: () => void): void {
    this.send(this.api.putNicheRecord(record), (saved) => {
      this.records.update((all) => [...without(all, saved), saved].sort((a, b) => a.day.localeCompare(b.day)));
      done?.();
    });
  }

  removeRecord(record: NicheRecord): void {
    this.send(this.api.deleteNicheRecord(record.nicheId, record.day), () =>
      this.records.update((all) => without(all, record)),
    );
  }

  private send<T>(request: Observable<T>, done: (result: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (result) => {
        this.busy.set(false);
        done(result);
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
      },
    });
  }
}

const without = (all: NicheRecord[], { nicheId, day }: NicheRecord) =>
  all.filter((r) => r.nicheId !== nicheId || r.day !== day);
