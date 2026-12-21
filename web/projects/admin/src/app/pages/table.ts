import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminColumn, AdminTable, Row, apiError } from '@erkek/shared';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Password } from 'primeng/password';
import { Select } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { Toolbar } from 'primeng/toolbar';
import { Tooltip } from 'primeng/tooltip';
import { AdminApi, InputKind, formatCell, inputKind, toApiValue } from '../admin-api';

interface Editing {
  mode: 'create' | 'edit';
  id: string;
  original: Row;
  values: Row;
}

interface Messaging {
  userId: string;
  email: string;
}

@Component({
  selector: 'adm-table',
  imports: [
    FormsModule,
    TableModule,
    Toolbar,
    Button,
    IconField,
    InputIcon,
    InputText,
    Textarea,
    Select,
    ToggleSwitch,
    Password,
    Dialog,
    Message,
    Tag,
    Tooltip,
  ],
  template: `
    <p-toolbar styleClass="table-toolbar">
      <ng-template #start>
        <div class="title-block">
          <h1 class="page-title">{{ table() }}</h1>
          <span class="muted">{{ total() }} {{ total() === 1 ? 'row' : 'rows' }}</span>
          @if (meta() && !meta()!.primaryKey) {
            <p-tag value="read-only" severity="secondary" icon="pi pi-lock" />
          }
        </div>
      </ng-template>
      <ng-template #end>
        <div class="toolbar-actions">
          <p-iconfield>
            <p-inputicon styleClass="pi pi-search" />
            <input
              pInputText
              type="search"
              placeholder="Search…"
              [value]="q()"
              (keyup.enter)="search($any($event.target).value)"
              (search)="search($any($event.target).value)"
            />
          </p-iconfield>
          <p-button icon="pi pi-refresh" severity="secondary" [outlined]="true" pTooltip="Reload" (onClick)="load()" />
          @if (meta()?.primaryKey) {
            <p-button label="New row" icon="pi pi-plus" (onClick)="openCreate()" />
          }
        </div>
      </ng-template>
    </p-toolbar>

    @if (error()) {
      <p-message severity="error" [text]="error()" styleClass="mb" [closable]="true" (onClose)="error.set('')" />
    }

    @if (meta(); as m) {
      <p-table
        [value]="rows()"
        [columns]="visibleColumns()"
        [lazy]="true"
        (onLazyLoad)="onLazyLoad($event)"
        [paginator]="true"
        [first]="first()"
        [rows]="limit()"
        [totalRecords]="total()"
        [rowsPerPageOptions]="[25, 50, 100]"
        [loading]="loading()"
        [showCurrentPageReport]="true"
        currentPageReportTemplate="{first}–{last} of {totalRecords}"
        [scrollable]="true"
        stripedRows
        size="small"
        styleClass="data-table"
      >
        <ng-template #header let-columns>
          <tr>
            @for (c of columns; track c.name) {
              <th [pSortableColumn]="c.name">
                <div class="th">
                  <span>
                    @if (c.primaryKey) {
                      <i class="pi pi-key pk"></i>
                    }
                    {{ c.name }}
                  </span>
                  <p-sortIcon [field]="c.name" />
                </div>
                <div class="muted col-type">{{ c.type }}</div>
              </th>
            }
            @if (m.primaryKey) {
              <th alignFrozen="right" pFrozenColumn class="actions-col"></th>
            }
          </tr>
        </ng-template>
        <ng-template #body let-r let-columns="columns">
          <tr>
            @for (c of columns; track c.name) {
              <td class="cell" [class.null]="r[c.name] === null || r[c.name] === undefined" [title]="cell(r[c.name])">
                @if (kind(c) === 'checkbox' && r[c.name] !== null && r[c.name] !== undefined) {
                  <i [class]="r[c.name] ? 'pi pi-check-circle yes' : 'pi pi-times-circle no'"></i>
                } @else {
                  {{ cell(r[c.name]) }}
                }
              </td>
            }
            @if (m.primaryKey) {
              <td alignFrozen="right" pFrozenColumn class="actions-col">
                <div class="row-actions">
                  <p-button
                    icon="pi pi-pencil"
                    [text]="true"
                    [rounded]="true"
                    size="small"
                    pTooltip="Edit"
                    ariaLabel="Edit"
                    (onClick)="openEdit(r)"
                  />
                  @if (table() === 'users' && r['telegram_chat_id']) {
                    <p-button
                      icon="pi pi-telegram"
                      [text]="true"
                      [rounded]="true"
                      size="small"
                      severity="info"
                      pTooltip="Message on Telegram"
                      ariaLabel="Message on Telegram"
                      (onClick)="openMessage(r)"
                    />
                  }
                  <p-button
                    icon="pi pi-trash"
                    [text]="true"
                    [rounded]="true"
                    size="small"
                    severity="danger"
                    pTooltip="Delete"
                    ariaLabel="Delete"
                    (onClick)="remove(r)"
                  />
                </div>
              </td>
            }
          </tr>
        </ng-template>
        <ng-template #emptymessage let-columns>
          <tr>
            <td [attr.colspan]="columns.length + 1" class="muted empty">No rows</td>
          </tr>
        </ng-template>
      </p-table>
    }

    <p-dialog
      [header]="editing()?.mode === 'create' ? 'New row' : 'Edit row ' + (editing()?.id ?? '')"
      [visible]="!!editing()"
      (visibleChange)="!$event && editing.set(null)"
      [modal]="true"
      [draggable]="false"
      [style]="{ width: 'min(640px, 94vw)' }"
      [contentStyle]="{ 'max-height': '70vh' }"
    >
      @if (editing(); as e) {
        <form class="stack" (submit)="save($event)">
          @for (c of editableColumns(); track c.name) {
            <div class="field">
              <label [for]="'f-' + c.name">
                {{ c.name }}
                <small class="muted"
                  >{{ c.type }}{{ c.nullable ? ' · nullable' : '' }}{{ c.hasDefault ? ' · has default' : '' }}</small
                >
              </label>
              @switch (kind(c)) {
                @case ('checkbox') {
                  <p-toggleswitch
                    [inputId]="'f-' + c.name"
                    [ngModel]="!!e.values[c.name]"
                    (ngModelChange)="setValue(c.name, $event)"
                    [ngModelOptions]="{ standalone: true }"
                  />
                }
                @case ('enum') {
                  <p-select
                    [inputId]="'f-' + c.name"
                    [options]="c.enumValues ?? []"
                    [ngModel]="e.values[c.name] ?? null"
                    (ngModelChange)="setValue(c.name, $event ?? '')"
                    [ngModelOptions]="{ standalone: true }"
                    [showClear]="c.nullable || e.mode === 'create'"
                    placeholder="—"
                    appendTo="body"
                    [fluid]="true"
                  />
                }
                @case ('textarea') {
                  <textarea
                    pTextarea
                    [id]="'f-' + c.name"
                    rows="1"
                    [autoResize]="true"
                    [value]="str(e.values[c.name])"
                    (input)="setValue(c.name, $any($event.target).value)"
                    fluid
                  ></textarea>
                }
                @case ('json') {
                  <textarea
                    pTextarea
                    class="mono"
                    [id]="'f-' + c.name"
                    rows="4"
                    [autoResize]="true"
                    [value]="str(e.values[c.name])"
                    (input)="setValue(c.name, $any($event.target).value)"
                    fluid
                  ></textarea>
                }
                @default {
                  <input
                    pInputText
                    [id]="'f-' + c.name"
                    [value]="str(e.values[c.name])"
                    [attr.inputmode]="kind(c) === 'number' ? 'decimal' : null"
                    [placeholder]="kind(c) === 'datetime' ? '2026-01-31T12:00:00Z' : ''"
                    (input)="setValue(c.name, $any($event.target).value)"
                    fluid
                  />
                }
              }
            </div>
          }
          @if (table() === 'users') {
            <div class="field">
              <label for="f-password">
                password
                <small class="muted">{{
                  e.mode === 'edit' ? 'leave empty to keep the current one' : 'required'
                }}</small>
              </label>
              <p-password
                inputId="f-password"
                [ngModel]="str(e.values['password'])"
                (ngModelChange)="setValue('password', $event)"
                [ngModelOptions]="{ standalone: true }"
                [feedback]="false"
                [toggleMask]="true"
                autocomplete="new-password"
                [fluid]="true"
              />
            </div>
          }
          @if (dialogError()) {
            <p-message severity="error" [text]="dialogError()" />
          }
        </form>
      }
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="editing.set(null)" />
        <p-button label="Save" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>

    <p-dialog
      header="Telegram message"
      [visible]="!!messaging()"
      (visibleChange)="!$event && messaging.set(null)"
      [modal]="true"
      [draggable]="false"
      [style]="{ width: 'min(480px, 94vw)' }"
    >
      @if (messaging(); as msg) {
        <div class="stack">
          <span class="muted">To {{ msg.email }}</span>
          <textarea
            pTextarea
            rows="4"
            [autoResize]="true"
            [ngModel]="messageText()"
            (ngModelChange)="messageText.set($event)"
            placeholder="Message text"
            aria-label="Message text"
            fluid
          ></textarea>
        </div>
      }
      <ng-template #footer>
        <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="messaging.set(null)" />
        <p-button
          label="Send"
          icon="pi pi-send"
          [loading]="saving()"
          [disabled]="!messageText().trim()"
          (onClick)="sendMessage()"
        />
      </ng-template>
    </p-dialog>
  `,
})
export class TablePage {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  /** Bound from the :table route parameter. */
  readonly table = input.required<string>();

  readonly meta = signal<AdminTable | null>(null);
  readonly rows = signal<Row[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly limit = signal(50);
  readonly sort = signal('');
  readonly order = signal<'asc' | 'desc'>('desc');
  readonly q = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly dialogError = signal('');
  readonly editing = signal<Editing | null>(null);
  readonly messaging = signal<Messaging | null>(null);
  readonly messageText = signal('');

  readonly page = computed(() => Math.floor(this.first() / this.limit()) + 1);
  readonly visibleColumns = computed(() => this.meta()?.columns.filter((c) => !c.hidden) ?? []);
  readonly editableColumns = computed(() => this.visibleColumns().filter((c) => !c.readOnly));

  protected readonly cell = formatCell;
  protected readonly kind: (c: AdminColumn) => InputKind = inputKind;

  constructor() {
    // Reset state whenever the route switches to another table. The p-table is re-created with the
    // new metadata and asks for its first page through onLazyLoad.
    effect(() => {
      const name = this.table();
      untracked(() => {
        this.meta.set(null);
        this.rows.set([]);
        this.total.set(0);
        this.first.set(0);
        this.sort.set('');
        this.order.set('desc');
        this.q.set('');
        this.error.set('');
        this.editing.set(null);
        this.messaging.set(null);
        this.api.table(name).subscribe({
          next: (t) => this.meta.set(t),
          error: (e) => this.error.set(apiError(e)),
        });
      });
    });
  }

  onLazyLoad(ev: TableLazyLoadEvent): void {
    this.first.set(ev.first ?? 0);
    if (ev.rows) this.limit.set(ev.rows);
    const field = Array.isArray(ev.sortField) ? ev.sortField[0] : ev.sortField;
    if (field) {
      this.sort.set(field);
      this.order.set(ev.sortOrder === -1 ? 'desc' : 'asc');
    }
    this.load();
  }

  load(): void {
    const table = this.table();
    this.loading.set(true);
    this.api
      .rows(table, {
        page: this.page(),
        limit: this.limit(),
        sort: this.sort() || undefined,
        order: this.order(),
        q: this.q() || undefined,
      })
      .subscribe({
        next: (p) => {
          if (table !== this.table()) return;
          this.rows.set(p.rows);
          this.total.set(p.total);
          this.loading.set(false);
        },
        error: (e) => {
          this.error.set(apiError(e));
          this.loading.set(false);
        },
      });
  }

  search(q: string): void {
    const next = q.trim();
    if (next === this.q()) return;
    this.q.set(next);
    this.first.set(0);
    this.load();
  }

  str(v: unknown): string {
    if (v === null || v === undefined) return '';
    return typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
  }

  setValue(col: string, v: unknown): void {
    const e = this.editing();
    if (e) this.editing.set({ ...e, values: { ...e.values, [col]: v } });
  }

  openCreate(): void {
    this.dialogError.set('');
    this.editing.set({ mode: 'create', id: '', original: {}, values: {} });
  }

  openEdit(r: Row): void {
    const pk = this.meta()!.primaryKey;
    this.dialogError.set('');
    this.editing.set({ mode: 'edit', id: String(r[pk]), original: r, values: { ...r } });
  }

  save(ev?: Event): void {
    ev?.preventDefault();
    const e = this.editing();
    if (!e || this.saving()) return;

    const payload: Row = {};
    for (const c of this.editableColumns()) {
      if (!(c.name in e.values)) continue;
      const v = e.values[c.name];
      if (e.mode === 'edit' && this.str(v) === this.str(e.original[c.name])) continue;
      if (e.mode === 'create' && (v === '' || v === undefined) && c.hasDefault) continue;
      payload[c.name] = toApiValue(c, v);
    }
    if (typeof e.values['password'] === 'string' && e.values['password'] !== '') {
      payload['password'] = e.values['password'];
    }

    this.saving.set(true);
    const req =
      e.mode === 'create' ? this.api.insert(this.table(), payload) : this.api.update(this.table(), e.id, payload);
    req.subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(null);
        this.toast.add({
          severity: 'success',
          summary: e.mode === 'create' ? 'Row created' : 'Row saved',
          detail: e.mode === 'edit' ? `${this.table()} · ${e.id}` : this.table(),
          life: 3000,
        });
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.dialogError.set(apiError(err));
      },
    });
  }

  remove(r: Row): void {
    const id = String(r[this.meta()!.primaryKey]);
    const table = this.table();
    this.confirm.confirm({
      header: 'Delete row?',
      message: `Delete row ${id} from ${table}? This cannot be undone.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-text',
      accept: () =>
        this.api.delete(table, id).subscribe({
          next: () => {
            this.toast.add({ severity: 'success', summary: 'Row deleted', detail: `${table} · ${id}`, life: 3000 });
            this.load();
          },
          error: (e) => this.toast.add({ severity: 'error', summary: 'Delete failed', detail: apiError(e) }),
        }),
    });
  }

  openMessage(r: Row): void {
    this.messageText.set('');
    this.messaging.set({ userId: String(r['id']), email: String(r['email']) });
  }

  sendMessage(): void {
    const m = this.messaging();
    const text = this.messageText().trim();
    if (!m || !text || this.saving()) return;
    this.saving.set(true);
    this.api.notifyUser(m.userId, text).subscribe({
      next: () => {
        this.saving.set(false);
        this.messaging.set(null);
        this.toast.add({ severity: 'success', summary: 'Message sent', detail: m.email, life: 3000 });
      },
      error: (e) => {
        this.saving.set(false);
        this.toast.add({ severity: 'error', summary: 'Message failed', detail: apiError(e) });
      },
    });
  }
}
