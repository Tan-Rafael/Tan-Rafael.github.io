/** Konsol perintah (Ctrl+K): daftar perintah, pencocokan kabur, dan penguraian perintah bebas. Semua murni. */
import { SECTION_IDS, isSectionId } from '../data/sections';
import type { Lang, Project, SectionId } from '../data/types';
import { t, type Key } from '../i18n';
import { projectSlug } from './projects';

export type Action =
  | { type: 'go'; section: SectionId }
  | { type: 'theme'; value: 'auto' | 'dark' | 'light' }
  | { type: 'lang'; value: Lang }
  | { type: 'motion'; value: 'on' | 'off' | 'auto' }
  | { type: 'peek' }
  | { type: 'reset' }
  | { type: 'print' }
  | { type: 'snake' }
  | { type: 'python' }
  | { type: 'github' }
  | { type: 'open'; project: string }
  | { type: 'help' };

export type Group = 'go' | 'view' | 'do';
export interface CommandItem {
  id: string;
  group: Group;
  label: string;
  /** Kata kunci tambahan (dua bahasa) yang ikut dicocokkan. */
  keywords: string;
  action: Action;
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function listCommands(lang: Lang, projects: readonly Project[]): CommandItem[] {
  const tr = (k: Key, v?: Record<string, string | number>) => t(lang, k, v);
  const both = (k: Key) => `${t('en', k)} ${t('id', k)}`;
  const items: CommandItem[] = [];
  for (const sec of SECTION_IDS) {
    const nk = `nav.${sec}` as Key;
    items.push({ id: `go:${sec}`, group: 'go', label: tr('console.go', { name: tr(nk) }), keywords: `go ${sec} ${both(nk)} pergi buka`, action: { type: 'go', section: sec } });
  }
  const themeName = (v: 'auto' | 'dark' | 'light') => tr(`controls.theme.${v}` as Key);
  for (const v of ['auto', 'dark', 'light'] as const)
    items.push({ id: `theme:${v}`, group: 'view', label: tr('console.theme', { value: themeName(v) }), keywords: `theme tema ${v} ${both(`controls.theme.${v}` as Key)}`, action: { type: 'theme', value: v } });
  for (const v of ['id', 'en'] as const)
    items.push({ id: `lang:${v}`, group: 'view', label: tr('console.lang', { value: v === 'id' ? 'Bahasa Indonesia' : 'English' }), keywords: `lang language bahasa ${v} ${v === 'id' ? 'indonesia' : 'english inggris'}`, action: { type: 'lang', value: v } });
  for (const v of ['on', 'off'] as const)
    items.push({ id: `motion:${v}`, group: 'view', label: tr('console.motion', { value: tr(v === 'on' ? 'controls.motionOn' : 'controls.motionOff') }), keywords: `motion gerak animation animasi ${v}`, action: { type: 'motion', value: v } });
  items.push({ id: 'peek', group: 'view', label: tr('console.peek'), keywords: 'peek intip scene hide panel sembunyikan', action: { type: 'peek' } });
  items.push({ id: 'reset', group: 'view', label: tr('console.reset'), keywords: 'reset camera kamera view', action: { type: 'reset' } });
  items.push({ id: 'print', group: 'do', label: tr('console.print'), keywords: 'print cetak cv resume pdf', action: { type: 'print' } });
  items.push({ id: 'snake', group: 'do', label: tr('console.snake'), keywords: 'snake game play main permainan arcade', action: { type: 'snake' } });
  items.push({ id: 'python', group: 'do', label: tr('console.python'), keywords: 'python playground pyodide run code kode jalankan', action: { type: 'python' } });
  items.push({ id: 'github', group: 'do', label: tr('console.github'), keywords: 'github profile profil repo', action: { type: 'github' } });
  for (const p of projects.slice(0, 12))
    items.push({ id: `open:${projectSlug(p)}`, group: 'go', label: tr('console.open', { name: p.title }), keywords: `open buka project proyek ${p.title} ${p.language ?? ''}`, action: { type: 'open', project: projectSlug(p) } });
  return items;
}

/** Skor kecocokan; null bila ada kata yang tidak cocok. Awal kata dan awal label diberi bobot lebih. */
export function scoreItem(item: CommandItem, query: string): number | null {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 0;
  const label = fold(item.label);
  const hay = `${label} ${fold(item.keywords)}`;
  const words = hay.split(/[^a-z0-9]+/).filter(Boolean);
  let score = 0;
  for (const tok of tokens) {
    if (!hay.includes(tok)) return null;
    score += words.some((w) => w.startsWith(tok)) ? 3 : 1;
    if (label.startsWith(tok)) score += 2;
  }
  return score;
}

export function matchCommands(items: readonly CommandItem[], query: string): CommandItem[] {
  const scored: Array<{ item: CommandItem; score: number; i: number }> = [];
  items.forEach((item, i) => {
    const score = scoreItem(item, query);
    if (score !== null) scored.push({ item, score, i });
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.map((s) => s.item);
}

const SECTION_ALIASES: Record<string, SectionId> = {
  home: 'hero', beranda: 'hero', tentang: 'about', skill: 'skills', proyek: 'projects', project: 'projects', stats: 'github', statistik: 'github', game: 'arcade', lab: 'arcade', perjalanan: 'journey', timeline: 'journey', kontak: 'contact',
};

/** Urai perintah ketikan bebas, mis. "theme light", "go about", "lang en", "open neural". Null bila tidak dikenal. */
export function parseCommand(input: string): Action | null {
  const text = fold(input).replace(/^[:>/\s]+/, '');
  if (!text) return null;
  const [head = '', ...restParts] = text.split(/\s+/);
  const rest = restParts.join(' ');
  const section = (w: string): SectionId | null => (isSectionId(w) ? w : (SECTION_ALIASES[w] ?? null));
  switch (head) {
    case 'help':
    case '?':
    case 'bantuan':
      return { type: 'help' };
    case 'go':
    case 'goto':
    case 'pergi': {
      const s = section(rest);
      return s ? { type: 'go', section: s } : null;
    }
    case 'theme':
    case 'tema': {
      const map: Record<string, 'auto' | 'dark' | 'light'> = { auto: 'auto', otomatis: 'auto', dark: 'dark', gelap: 'dark', light: 'light', terang: 'light' };
      const v = map[rest];
      return v ? { type: 'theme', value: v } : null;
    }
    case 'lang':
    case 'language':
    case 'bahasa': {
      const v = rest === 'id' || rest === 'indonesia' ? 'id' : rest === 'en' || rest === 'english' || rest === 'inggris' ? 'en' : null;
      return v ? { type: 'lang', value: v } : null;
    }
    case 'motion':
    case 'gerak': {
      const v = ['on', 'hidup', 'nyala'].includes(rest) ? 'on' : ['off', 'mati'].includes(rest) ? 'off' : rest === 'auto' ? 'auto' : null;
      return v ? { type: 'motion', value: v } : null;
    }
    case 'peek':
    case 'intip':
      return { type: 'peek' };
    case 'reset':
      return { type: 'reset' };
    case 'print':
    case 'cetak':
    case 'cv':
      return { type: 'print' };
    case 'snake':
      return { type: 'snake' };
    case 'python':
    case 'py':
      return { type: 'python' };
    case 'github':
    case 'gh':
      return { type: 'github' };
    case 'open':
    case 'buka':
      return rest ? { type: 'open', project: rest } : null;
    default: {
      const s = section(text);
      return s ? { type: 'go', section: s } : null;
    }
  }
}
