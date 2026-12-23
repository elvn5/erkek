import { HttpErrorResponse } from '@angular/common/http';
import { Post, apiError } from '@erkek/shared';

/** "Dec 23, 2026". */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** "Dec 23, 2026, 3:45 PM"; empty for a missing date. */
export function dateTime(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

/** The API's message for a failed resource, which wraps HTTP errors in an Error. */
export function loadError(err: Error | undefined): string {
  const http = err instanceof HttpErrorResponse ? err : err?.cause;
  return apiError(http, 'Could not load the data');
}

export function kindOf(post: Pick<Post, 'title' | 'replyToId'>): 'story' | 'short' | 'reply' {
  if (post.title) return 'story';
  return post.replyToId ? 'reply' : 'short';
}

export const KIND_LABELS = { story: 'Story', short: 'Short post', reply: 'Reply' } as const;

/** Length as the API counts it: characters, not UTF-16 units. */
export function charCount(text: string): number {
  return [...text.trim()].length;
}

/** ?page= from the URL as a page number. */
export function toPage(value: unknown): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** The first round axis limit (2, 4, 10, 20, 40, 100…) that fits max; its half is whole too. */
export function axisTop(max: number): number {
  for (let unit = 1; ; unit *= 10) {
    for (const step of [2, 4, 10]) {
      if (step * unit >= max) return step * unit;
    }
  }
}
