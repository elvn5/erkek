import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Skeleton } from 'primeng/skeleton';
import { AdminApi } from '../admin-api';
import { BarChart, BarPoint } from '../ui/bar-chart';
import { LoadError } from '../ui/load-error';

interface Tile {
  label: string;
  value: number;
  note: string;
}

@Component({
  selector: 'adm-dashboard',
  imports: [Skeleton, BarChart, LoadError],
  template: `
    <h1 class="page-title">Dashboard</h1>
    @if (data.error()) {
      <adm-load-error [error]="data.error()" (retry)="data.reload()" />
    } @else if (data.value(); as d) {
      <section class="tiles" aria-label="Totals">
        @for (t of tiles(); track t.label) {
          <div class="panel tile">
            <span class="muted">{{ t.label }}</span>
            <b>{{ t.value.toLocaleString('en-US') }}</b>
            <span class="muted note">{{ t.note }}</span>
          </div>
        }
      </section>

      <div class="charts">
        <adm-bar-chart class="panel" title="New users per day" [points]="users()" />
        <adm-bar-chart class="panel" title="New posts and replies per day" [points]="posts()" />
      </div>
      <details class="numbers">
        <summary>Daily numbers (days in UTC)</summary>
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th>New users</th>
              <th>New posts and replies</th>
            </tr>
          </thead>
          <tbody>
            @for (day of d.daily; track day.date) {
              <tr>
                <td>{{ dayLabel(day.date) }}</td>
                <td>{{ day.users }}</td>
                <td>{{ day.posts }}</td>
              </tr>
            }
          </tbody>
        </table>
      </details>

      <section class="panel">
        <h2 class="section-title">Quests</h2>
        @for (q of d.quests; track q.id) {
          <div class="quest-stat">
            <span>{{ q.position }}. {{ q.title }}</span>
            <span class="muted">{{ q.completed }} finished of {{ q.started }} started</span>
            <span class="meter" aria-hidden="true">
              <span [style.width.%]="q.started ? (q.completed / q.started) * 100 : 0"></span>
            </span>
          </div>
        } @empty {
          <p class="muted">There are no quests yet.</p>
        }
      </section>
    } @else {
      <div class="tiles" aria-busy="true" aria-label="Loading">
        @for (i of [1, 2, 3, 4, 5, 6]; track i) {
          <p-skeleton height="104px" borderRadius="12px" />
        }
      </div>
      <p-skeleton height="220px" borderRadius="12px" />
    }
  `,
})
export class DashboardPage {
  private readonly api = inject(AdminApi);
  protected readonly data = rxResource({ stream: () => this.api.dashboard() });

  protected readonly tiles = computed<Tile[]>(() => {
    const t = this.data.value()?.totals;
    if (!t) return [];
    return [
      { label: 'Users', value: t.users, note: `${t.verifiedUsers} with a confirmed email` },
      { label: 'New users', value: t.newUsers7Days, note: 'in the last 7 days' },
      { label: 'Active users', value: t.activeUsers7Days, note: 'in the last 7 days' },
      { label: 'Stories', value: t.stories, note: `and ${t.shortPosts} short posts` },
      { label: 'New posts and replies', value: t.newPosts7Days, note: 'in the last 7 days' },
      { label: 'Replies', value: t.replies, note: `and ${t.likes} likes` },
    ];
  });
  protected readonly users = computed(() => this.series('users'));
  protected readonly posts = computed(() => this.series('posts'));

  /** "2026-12-23" → "Dec 23", without shifting the UTC day into the local zone. */
  protected dayLabel(date: string): string {
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  private series(key: 'users' | 'posts'): BarPoint[] {
    return (this.data.value()?.daily ?? []).map((d) => ({ label: this.dayLabel(d.date), value: d[key] }));
  }
}
