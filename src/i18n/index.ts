import type { Lang } from '../data/types';
import { dict, type Key } from './dict';

export type { Key } from './dict';
export type Vars = Record<string, string | number>;

/** Terjemahkan kunci. Parameter {nama} diganti dari `vars`; kunci hilang jatuh ke bahasa Inggris, lalu ke kuncinya. */
export function t(lang: Lang, key: Key, vars?: Vars): string {
  const raw = dict[lang][key] ?? dict.en[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

export function pick<T extends string>(lang: Lang, v: Readonly<Record<Lang, T>> | T | null | undefined): T | '' {
  if (v == null) return '';
  return typeof v === 'string' ? v : v[lang];
}

export function formatNumber(lang: Lang, n: number): string {
  return new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-US').format(n);
}

export function formatDate(lang: Lang, iso: string | number | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(d);
}

/** Selisih waktu relatif singkat, mis. "3 jam lalu". */
export function formatAgo(lang: Lang, ms: number): string {
  const rtf = new Intl.RelativeTimeFormat(lang === 'id' ? 'id' : 'en', { numeric: 'auto' });
  const m = Math.round(ms / 60000);
  if (m < 60) return rtf.format(-Math.max(1, m), 'minute');
  const h = Math.round(m / 60);
  if (h < 48) return rtf.format(-h, 'hour');
  return rtf.format(-Math.round(h / 24), 'day');
}
