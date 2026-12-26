import { Pipe, PipeTransform, signal } from '@angular/core';
import { MESSAGES, Message } from './messages';

export type Lang = 'ru' | 'en' | 'tr' | 'ky';

export const LANGS: { id: Lang; name: string }[] = [
  { id: 'ru', name: 'Русский' },
  { id: 'en', name: 'English' },
  { id: 'tr', name: 'Türkçe' },
  { id: 'ky', name: 'Кыргызча' },
];

/** Also read by the inline script in index.html. */
const STORAGE_KEY = 'erkek.lang';
/** Position of each language in the values of MESSAGES; English is the key itself. */
const COLUMN = { ru: 0, tr: 1, ky: 2 } as const;

type Texts = Record<string, readonly [ru: string, tr: string, ky: string]>;
/** All that is loaded so far. */
const texts: Texts = { ...MESSAGES };

/** For texts that only some pages need: their module adds them as it loads. */
export function addMessages(more: Texts): void {
  Object.assign(texts, more);
}

type Params = Record<string, string | number>;

const current = signal<Lang>(initialLang());

/** The language of the interface. Texts read it, so templates and computeds follow a change at once. */
export const lang = current.asReadonly();

/** Switches the interface and remembers the choice in this browser. */
export function setLang(value: Lang): void {
  current.set(value);
  document.documentElement.setAttribute('lang', value);
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* storage unavailable */
  }
}

/** The saved choice, else the browser's language, else English. The server always renders English. */
function initialLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
  for (const tag of [saved, ...(navigator.languages ?? [])]) {
    const known = LANGS.find((l) => l.id === tag?.slice(0, 2).toLowerCase());
    if (known) return known.id;
  }
  return 'en';
}

/** The text in the current language, with {placeholders} filled in. */
export function t(message: Message, params?: Params): string {
  return fill(translate(message), params);
}

/** The form of a "one|other" text that fits `n`. {n} is filled with `shown`, or with `n` itself. */
export function plural(message: Message, n: number, shown: string | number = n): string {
  const forms = translate(message).split('|');
  const category = new Intl.PluralRules(lang() === 'ky' ? 'en' : lang()).select(n);
  const index = category === 'one' ? 0 : category === 'few' ? 1 : forms.length - 1;
  return fill(forms[index], { n: shown });
}

/** For texts known only at run time, such as API errors: translated when we have them, else as they are. */
export function tryT(text: string): string {
  return Object.hasOwn(texts, text) ? t(text as Message) : text;
}

function translate(message: Message): string {
  const l = lang();
  return l === 'en' ? message.split('##')[0] : texts[message][COLUMN[l]];
}

function fill(text: string, params?: Params): string {
  return params ? text.replace(/\{(\w+)\}/g, (all, key) => String(params[key] ?? all)) : text;
}

/** `{{ 'Follow' | t }}`. Impure, so that it runs again when the language changes. */
@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform {
  transform(message: Message, params?: Params): string {
    return t(message, params);
  }
}

/** `{{ error() | tryT }}`: see tryT(). */
@Pipe({ name: 'tryT', pure: false })
export class TryTPipe implements PipeTransform {
  transform(text: string): string {
    return tryT(text);
  }
}
