import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AdminUserQuest, apiError } from '@erkek/shared';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { AdminApi } from '../admin-api';
import { AskService } from '../ask.service';
import { dateTime } from '../format';
import { LoadError } from '../ui/load-error';

/** Create, edit and delete one user's progress on the quests of the path. */
@Component({
  selector: 'adm-user-progress',
  imports: [FormsModule, Button, Dialog, InputNumber, Message, Select, Skeleton, Tag, LoadError],
  template: `
    <section class="panel">
      <div class="page-head">
        <h2 class="section-title">Quest progress</h2>
        @if (quests.hasValue()) {
          <p-button
            label="Add progress"
            icon="pi pi-plus"
            severity="secondary"
            [outlined]="true"
            [disabled]="!available().length"
            (onClick)="openNew()"
          />
        }
      </div>

      @if (quests.error()) {
        <adm-load-error [error]="quests.error()" (retry)="quests.reload()" />
      } @else if (quests.hasValue()) {
        @for (q of started(); track q.questId) {
          <div class="progress-row">
            <div class="grow">
              <b>{{ q.position ? q.position + '. ' : '' }}{{ q.title }}</b>
              <div class="muted">
                {{ q.progress }} of {{ q.target }} · started {{ dateTime(q.startedAt) }}
                @if (q.completedAt) {
                  · finished {{ dateTime(q.completedAt) }}
                }
              </div>
              <span class="meter" aria-hidden="true"
                ><span [style.width.%]="(q.progress / q.target) * 100"></span
              ></span>
            </div>
            <p-tag
              [value]="q.completedAt ? 'Finished' : 'In progress'"
              [severity]="q.completedAt ? 'success' : 'secondary'"
            />
            <div class="actions">
              <p-button
                icon="pi pi-pencil"
                [text]="true"
                [rounded]="true"
                [ariaLabel]="'Edit progress on ' + q.title"
                (onClick)="openEdit(q)"
              />
              <p-button
                icon="pi pi-trash"
                [text]="true"
                [rounded]="true"
                severity="danger"
                [ariaLabel]="'Delete progress on ' + q.title"
                (onClick)="remove(q)"
              />
            </div>
          </div>
        } @empty {
          <p class="empty muted">This user has not started any quest.</p>
        }
      } @else {
        <p-skeleton height="64px" aria-busy="true" aria-label="Loading" />
      }
    </section>

    <p-dialog
      [header]="creating() ? 'Add progress' : 'Edit progress'"
      [visible]="!!quest()"
      (visibleChange)="!$event && quest.set(null)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [style]="{ width: 'min(440px, 94vw)' }"
    >
      @if (quest(); as q) {
        <form class="stack" (ngSubmit)="save(q)">
          <div class="field">
            <label for="quest">Quest</label>
            @if (creating()) {
              <p-select
                inputId="quest"
                name="quest"
                [options]="available()"
                optionLabel="title"
                [ngModel]="q"
                (ngModelChange)="pick($event)"
                [fluid]="true"
                appendTo="body"
              />
            } @else {
              <span id="quest">{{ q.title }}</span>
            }
          </div>
          <div class="field">
            <label for="progress">Done, out of {{ q.target }}</label>
            <p-inputnumber
              inputId="progress"
              name="progress"
              [ngModel]="amount()"
              (ngModelChange)="amount.set($event)"
              (onInput)="amount.set($any($event.value))"
              [min]="0"
              [max]="q.target"
              [showButtons]="true"
              [useGrouping]="false"
              [fluid]="true"
            />
            <small class="muted">The quest is finished at {{ q.target }}.</small>
          </div>
          @if (error()) {
            <p-message severity="error">{{ error() }}</p-message>
          }
          <div class="form-actions">
            <p-button label="Cancel" severity="secondary" [outlined]="true" type="button" (onClick)="quest.set(null)" />
            <p-button type="submit" label="Save" [loading]="busy()" [disabled]="amount() === null" />
          </div>
        </form>
      }
    </p-dialog>
  `,
})
export class UserProgress {
  private readonly api = inject(AdminApi);
  private readonly ask = inject(AskService);

  readonly userId = input.required<string>();

  protected readonly dateTime = dateTime;
  protected readonly quests = rxResource({
    params: () => this.userId(),
    stream: ({ params: id }) => this.api.progress(id),
  });
  private readonly all = computed(() => (this.quests.hasValue() ? this.quests.value() : []));
  protected readonly started = computed(() => this.all().filter((q) => q.started));
  protected readonly available = computed(() => this.all().filter((q) => !q.started));

  /** The quest in the dialog; null while it is closed. */
  protected readonly quest = signal<AdminUserQuest | null>(null);
  protected readonly creating = computed(() => !this.quest()?.started);
  protected readonly amount = signal<number | null>(0);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected openNew(): void {
    this.pick(this.available()[0]);
  }

  protected openEdit(q: AdminUserQuest): void {
    this.pick(q);
  }

  protected pick(q: AdminUserQuest): void {
    this.error.set('');
    this.amount.set(q.progress);
    this.quest.set(q);
  }

  protected save(q: AdminUserQuest): void {
    const amount = this.amount();
    if (amount === null || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.setProgress(this.userId(), q.questId, amount).subscribe({
      next: (quests) => {
        this.busy.set(false);
        this.quests.set(quests);
        this.quest.set(null);
        this.ask.success('Progress saved');
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiError(e));
      },
    });
  }

  protected remove(q: AdminUserQuest): void {
    this.ask.delete({
      header: 'Delete progress?',
      message: `“${q.title}” (${q.progress} of ${q.target}) will become not started for this user.`,
      request: () => this.api.deleteProgress(this.userId(), q.questId),
      success: 'Progress deleted',
      done: () => this.quests.reload(),
    });
  }
}
