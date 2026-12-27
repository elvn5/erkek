import { Lang, lang, plural } from './i18n/i18n';
import { Message } from './i18n/messages';

const LOCALE: Record<Lang, string> = { en: 'en-US', ru: 'ru-RU', tr: 'tr-TR', ky: 'ky-KG' };
/** Browsers may lack Kyrgyz dates, so these are spelled out here. */
const KY_MONTHS = [
  'январь',
  'февраль',
  'март',
  'апрель',
  'май',
  'июнь',
  'июль',
  'август',
  'сентябрь',
  'октябрь',
  'ноябрь',
  'декабрь',
];

type DateParts = Pick<Intl.DateTimeFormatOptions, 'month' | 'day' | 'year'>;

function formatDate(t: Date, parts: DateParts): string {
  if (lang() !== 'ky') return t.toLocaleDateString(LOCALE[lang()], parts);
  const month = KY_MONTHS[t.getMonth()];
  const day = parts.day ? `${t.getDate()}-${month}` : month;
  return parts.year ? `${t.getFullYear()}-ж., ${day}` : day;
}

function formatTime(t: Date): string {
  // Kyrgyz writes the time as Russian does.
  const locale = LOCALE[lang() === 'ky' ? 'ru' : lang()];
  return t.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
}

const UNITS: Record<Lang, { now: string; s: string; m: string; h: string; K: string; M: string }> = {
  en: { now: 'now', s: 's', m: 'm', h: 'h', K: 'K', M: 'M' },
  ru: { now: 'сейчас', s: ' с', m: ' мин', h: ' ч', K: ' тыс.', M: ' млн' },
  tr: { now: 'şimdi', s: ' sn', m: ' dk', h: ' sa', K: ' B', M: ' Mn' },
  ky: { now: 'азыр', s: ' сек', m: ' мүн', h: ' саат', K: ' миң', M: ' млн' },
};

/** Timeline time: "now", "42s", "5m", "3h", "Dec 5", "Dec 5, 2025". */
export function relativeTime(iso: string, now = Date.now()): string {
  const t = new Date(iso);
  const unit = UNITS[lang()];
  const s = Math.max(0, Math.floor((now - t.getTime()) / 1000));
  if (s < 5) return unit.now;
  if (s < 60) return s + unit.s;
  if (s < 3600) return Math.floor(s / 60) + unit.m;
  if (s < 86400) return Math.floor(s / 3600) + unit.h;
  if (t.getFullYear() === new Date(now).getFullYear()) return formatDate(t, { month: 'short', day: 'numeric' });
  return shortDate(iso);
}

/** Post page time: "3:45 PM · Dec 5, 2026". */
export function fullTime(iso: string): string {
  return `${formatTime(new Date(iso))} · ${shortDate(iso)}`;
}

/** "Dec 5, 2026". */
export function shortDate(iso: string): string {
  return formatDate(new Date(iso), { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Blog date: "December 21, 2026". */
export function longDate(iso: string): string {
  return formatDate(new Date(iso), { month: 'long', day: 'numeric', year: 'numeric' });
}

/** Month a member joined: "December 2026". */
export function joined(iso: string): string {
  return formatDate(new Date(iso), { month: 'long', year: 'numeric' });
}

/** 999, 1.2K, 34K, 1.5M. */
export function compactNumber(n: number): string {
  if (n < 1000) return String(n);
  const unit = UNITS[lang()];
  const [v, suffix] = n < 1_000_000 ? [n / 1000, unit.K] : [n / 1_000_000, unit.M];
  const short = v < 10 ? Math.floor(v * 10) / 10 : Math.floor(v);
  return short.toLocaleString(LOCALE[lang() === 'ky' ? 'ru' : lang()]) + suffix;
}

/** Kyrgyz writes numbers as Russian does. */
const numberLocale = () => LOCALE[lang() === 'ky' ? 'ru' : lang()];

/** An amount of money without a currency: "−1,250", "99.5". */
export function money(n: number): string {
  const digits = Math.abs(n) < 100 ? 2 : 0;
  // Never "-0".
  const rounded = Number(n.toFixed(digits)) || 0;
  return rounded.toLocaleString(numberLocale(), { maximumFractionDigits: digits }).replace('-', '−');
}

/** The same for an axis or a bubble: "−1.2K". */
export function shortMoney(n: number): string {
  return Math.abs(n) < 1000 ? money(n) : (n < 0 ? '−' : '') + compactNumber(Math.abs(n));
}

/** 0.125 is "12.5%". */
export function percent(share: number): string {
  return `${(Number((share * 100).toFixed(1)) || 0).toLocaleString(numberLocale())}%`.replace('-', '−');
}

/** A calendar day like "2026-12-05": "Dec 5"; with `month` only its month and year. */
export function dayLabel(day: string, month = false): string {
  const [y, m, d] = day.split('-').map(Number);
  return formatDate(
    new Date(y, m - 1, d),
    month ? { month: 'short', year: 'numeric' } : { month: 'short', day: 'numeric' },
  );
}

/** A plural text for a compact number: "3 posts", "1.2K posts". Shortened thousands always count as many. */
export function counted(message: Message, n: number): string {
  return plural(message, Math.min(n, 1000), compactNumber(n));
}

export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'mention'; text: string; username: string }
  | { kind: 'tag'; text: string }
  | { kind: 'url'; text: string; href: string };

const TOKEN = /(https?:\/\/[^\s]+)|(^|[^\w@])@(\w{3,15})|(^|[^\w#])#([\p{L}\p{N}_]+)/gu;

/** Splits post text into plain text, @mentions, #hashtags and links, for safe rendering. */
export function segments(body: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  const push = (text: string) => {
    if (text) out.push({ kind: 'text', text });
  };
  for (const m of body.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (m[1]) {
      const href = m[1].replace(/[.,!?)]+$/, '');
      push(body.slice(last, at));
      out.push({ kind: 'url', text: href.replace(/^https?:\/\/(www\.)?/, ''), href });
      last = at + href.length;
    } else if (m[3]) {
      const start = at + m[2].length;
      push(body.slice(last, start));
      out.push({ kind: 'mention', text: '@' + m[3], username: m[3] });
      last = start + 1 + m[3].length;
    } else if (m[5]) {
      const start = at + m[4].length;
      push(body.slice(last, start));
      out.push({ kind: 'tag', text: '#' + m[5] });
      last = start + 1 + m[5].length;
    }
  }
  push(body.slice(last));
  return out;
}

const AVATAR_COLORS = ['#1d9bf0', '#7856ff', '#f91880', '#ff7a00', '#00ba7c', '#e0245e', '#17bf63', '#794bc4'];

/** Stable background colour for an avatar without a picture. */
export function avatarColor(seed: string): string {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function displayName(u: { name: string; username: string }): string {
  return u.name.trim() || u.username;
}
