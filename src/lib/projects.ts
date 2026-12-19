/** Logika proyek murni: gabungan repo GitHub, pin, proyek manual, dan kartu contoh; pencarian, filter, urutan. */
import { pick } from '../i18n';
import type { Lang, Project } from '../data/types';
import type { GhActivity, GhRepo } from '../services/githubCore';

export type SortKey = 'pinned' | 'stars' | 'recent';
export interface ProjectFilter {
  query: string;
  language: string | null;
  topic: string | null;
  sort: SortKey;
}
export const emptyFilter: ProjectFilter = { query: '', language: null, topic: null, sort: 'pinned' };

export function repoToProject(r: GhRepo, pinned: boolean): Project {
  return {
    id: `gh-${r.name.toLowerCase()}`,
    title: r.name,
    description: r.description,
    url: r.url,
    homepage: r.homepage,
    language: r.language,
    topics: r.topics,
    stars: r.stars,
    forks: r.forks,
    pushedAt: r.pushedAt,
    pinned,
    origin: 'github',
  };
}

export interface BuildInput {
  repos: readonly GhRepo[] | null;
  pinnedNames: readonly string[];
  hiddenNames: readonly string[];
  manual: readonly Project[];
  samples: readonly Project[];
  showSamples: boolean;
}

export function buildProjects(i: BuildInput): Project[] {
  const pinned = new Set(i.pinnedNames.map((n) => n.toLowerCase()));
  const hidden = new Set(i.hiddenNames.map((n) => n.toLowerCase()));
  const fromRepos = (i.repos ?? [])
    .filter((r) => !r.fork && !hidden.has(r.name.toLowerCase()))
    .map((r) => repoToProject(r, pinned.has(r.name.toLowerCase())));
  const real = [...i.manual, ...fromRepos];
  if (real.length === 0 && i.showSamples) return [...i.samples];
  return real;
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchText(p: Project, lang: Lang): string {
  return fold([p.title, pick(lang, p.description as never) || '', p.language ?? '', p.topics.join(' ')].join(' '));
}

const time = (p: Project): number => (p.pushedAt ? Date.parse(p.pushedAt) || 0 : 0);

export function filterProjects(list: readonly Project[], f: ProjectFilter, lang: Lang): Project[] {
  const tokens = fold(f.query).split(/\s+/).filter(Boolean);
  const out = list.filter((p) => {
    if (f.language && p.language !== f.language) return false;
    if (f.topic && !p.topics.includes(f.topic)) return false;
    if (tokens.length === 0) return true;
    const hay = searchText(p, lang);
    return tokens.every((t) => hay.includes(t));
  });
  const byTitle = (a: Project, b: Project) => a.title.localeCompare(b.title);
  const cmp: Record<SortKey, (a: Project, b: Project) => number> = {
    pinned: (a, b) => Number(b.pinned) - Number(a.pinned) || b.stars - a.stars || time(b) - time(a) || byTitle(a, b),
    stars: (a, b) => b.stars - a.stars || time(b) - time(a) || byTitle(a, b),
    recent: (a, b) => time(b) - time(a) || b.stars - a.stars || byTitle(a, b),
  };
  return out.sort(cmp[f.sort]);
}

export interface Facet {
  name: string;
  count: number;
}

export function facets(list: readonly Project[]): { languages: Facet[]; topics: Facet[] } {
  const langs = new Map<string, number>();
  const topics = new Map<string, number>();
  for (const p of list) {
    if (p.language) langs.set(p.language, (langs.get(p.language) ?? 0) + 1);
    for (const t of p.topics) topics.set(t, (topics.get(t) ?? 0) + 1);
  }
  const toArr = (m: Map<string, number>): Facet[] =>
    [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { languages: toArr(langs), topics: toArr(topics).slice(0, 12) };
}

export const projectSlug = (p: Project): string => p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || p.id;

export function findProject(list: readonly Project[], key: string): Project | undefined {
  const k = key.trim().toLowerCase();
  if (!k) return undefined;
  return (
    list.find((p) => p.id.toLowerCase() === k || projectSlug(p) === k) ??
    list.find((p) => p.title.toLowerCase() === k) ??
    list.find((p) => projectSlug(p).includes(k) || p.title.toLowerCase().includes(k))
  );
}

/** 84 nilai 0..1 untuk batang 3D; null bila belum ada data aktivitas. */
export function toSceneActivity(a: GhActivity | null): number[] | null {
  if (!a) return null;
  const flat = a.weeks.flat();
  if (flat.length === 0) return null;
  const padded = Array.from({ length: 84 }, (_, i) => flat[i] ?? 0);
  const max = Math.max(1, ...padded);
  return padded.map((v) => v / max);
}
