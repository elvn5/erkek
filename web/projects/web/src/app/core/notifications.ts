import { Notification } from '@erkek/shared';
import { t } from './i18n/i18n';
import { Message } from './i18n/messages';

const VERB: Record<Notification['kind'], Message> = {
  like: 'liked your post',
  repost: 'reposted your post',
  reply: 'replied to you',
  mention: 'mentioned you',
  follow: 'followed you',
};

export function notificationVerb(n: Notification): string {
  return n.kind in VERB ? t(VERB[n.kind]) : '';
}

/** Where a click on the notification leads: the post, or the new follower. */
export function notificationLink(n: Notification): string[] {
  return n.post ? ['/', n.post.author.username, 'status', n.post.id] : ['/', n.actor.username];
}

/** One line of context: a story's title or the text of a short post or reply. */
export function notificationSnippet(n: Notification): string {
  return (n.post?.title || n.post?.body || '').replace(/\s+/g, ' ').trim();
}

/** Adds the next page, without what has already arrived live. */
export function append(loaded: Notification[], page: Notification[]): Notification[] {
  const ids = new Set(loaded.map((n) => n.id));
  return [...loaded, ...page.filter((n) => !ids.has(n.id))];
}

/**
 * Puts a freshly loaded first page on top of the loaded list. Null means the two do not overlap
 * (more than a page of news), so the list has to start over from the fresh page.
 */
export function mergeFresh(loaded: Notification[], fresh: Notification[], hasMore: boolean): Notification[] | null {
  if (!hasMore) return fresh;
  const last = fresh.at(-1);
  const at = loaded.findIndex((n) => n.id === last?.id);
  return at < 0 ? null : [...fresh, ...loaded.slice(at + 1)];
}

type Measure = (text: string) => number;

/** Cuts text to the width, ending in "…" when something was dropped. */
export function ellipsize(text: string, max: number, measure: Measure): string {
  if (measure(text) <= max) return text;
  const chars = [...text];
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(chars.slice(0, mid).join('').trimEnd() + '…') <= max) lo = mid;
    else hi = mid - 1;
  }
  return chars.slice(0, lo).join('').trimEnd() + '…';
}

/** Breaks text into at most `maxLines` lines; the last one is ellipsized. */
export function wrapText(text: string, max: number, maxLines: number, measure: Measure): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  while (words.length) {
    if (lines.length === maxLines - 1) {
      lines.push(ellipsize(words.join(' '), max, measure));
      break;
    }
    let line = words.shift()!;
    while (words.length && measure(`${line} ${words[0]}`) <= max) line += ` ${words.shift()}`;
    lines.push(ellipsize(line, max, measure));
  }
  return lines;
}
