import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Stats, apiError } from '@erkek/shared';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { AdminApi } from '../admin-api';

interface StatTile {
  label: string;
  icon: string;
  value: string | number;
}

@Component({
  selector: 'adm-dashboard',
  imports: [RouterLink, Card, Skeleton, TableModule, Tag, Message],
  template: `
    <h1 class="page-title">Dashboard</h1>
    @if (error()) {
      <p-message severity="error" [text]="error()" styleClass="mb" />
    }
    <div class="stats">
      @for (t of tiles(); track t.label) {
        <p-card styleClass="stat">
          <div class="stat-body">
            <span class="stat-icon"><i [class]="t.icon"></i></span>
            <div>
              <div class="muted stat-label">{{ t.label }}</div>
              <b class="stat-value">{{ t.value }}</b>
            </div>
          </div>
        </p-card>
      } @empty {
        @if (!error()) {
          @for (i of placeholders; track i) {
            <p-skeleton height="88px" borderRadius="12px" />
          }
        }
      }
    </div>

    <h2 class="section-title">Tables</h2>
    <p-table [value]="api.tables()" [tableStyle]="{ 'min-width': '32rem' }" stripedRows size="small">
      <ng-template #header>
        <tr>
          <th pSortableColumn="name">Table <p-sortIcon field="name" /></th>
          <th pSortableColumn="rowEstimate">Rows (estimate) <p-sortIcon field="rowEstimate" /></th>
          <th>Columns</th>
          <th>Primary key</th>
        </tr>
      </ng-template>
      <ng-template #body let-t>
        <tr>
          <td>
            <a [routerLink]="['/tables', t.name]"><i class="pi pi-table"></i> {{ t.name }}</a>
          </td>
          <td>{{ t.rowEstimate }}</td>
          <td>{{ t.columns.length }}</td>
          <td>
            @if (t.primaryKey) {
              <code>{{ t.primaryKey }}</code>
            } @else {
              <p-tag value="read-only" severity="secondary" icon="pi pi-lock" />
            }
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr>
          <td colspan="4" class="muted">No tables</td>
        </tr>
      </ng-template>
    </p-table>
  `,
})
export class DashboardPage {
  protected readonly api = inject(AdminApi);
  readonly stats = signal<Stats | null>(null);
  readonly error = signal('');
  protected readonly placeholders = [1, 2, 3, 4, 5, 6, 7];

  readonly tiles = computed<StatTile[]>(() => {
    const s = this.stats();
    if (!s) return [];
    return [
      { label: 'Users', icon: 'pi pi-users', value: s.users },
      { label: 'Verified', icon: 'pi pi-verified', value: s.verifiedUsers },
      { label: 'New in 7 days', icon: 'pi pi-user-plus', value: s.usersLast7Days },
      { label: 'Active sessions', icon: 'pi pi-bolt', value: s.activeSessions },
      { label: 'Telegram linked', icon: 'pi pi-telegram', value: s.telegramLinked },
      { label: 'Notes', icon: 'pi pi-file', value: s.notes },
      { label: 'Database size', icon: 'pi pi-database', value: `${s.databaseSizeMiB} MiB` },
    ];
  });

  constructor() {
    this.api.stats().subscribe({
      next: (s) => this.stats.set(s),
      error: (e) => this.error.set(apiError(e)),
    });
  }
}
