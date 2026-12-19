import { describe, expect, it } from 'vitest';
import { sampleProjects } from '../data/projects';
import type { Project } from '../data/types';
import type { GhRepo } from '../services/githubCore';
import { buildProjects, emptyFilter, facets, filterProjects, findProject, projectSlug, toSceneActivity } from './projects';

const repo = (o: Partial<GhRepo> & { name: string }): GhRepo => ({
  fullName: `u/${o.name}`,
  description: null,
  url: `https://github.com/u/${o.name}`,
  homepage: null,
  language: null,
  topics: [],
  stars: 0,
  forks: 0,
  pushedAt: null,
  createdAt: null,
  fork: false,
  archived: false,
  ...o,
});

const repos: GhRepo[] = [
  repo({ name: 'neural-notes', description: 'Catatan Neural Network', language: 'Python', topics: ['ml', 'notes'], stars: 5, pushedAt: '2026-11-01T00:00:00Z' }),
  repo({ name: 'web-bits', description: 'Small web toys', language: 'TypeScript', topics: ['web'], stars: 9, pushedAt: '2026-12-01T00:00:00Z' }),
  repo({ name: 'forked', fork: true, language: 'Go', stars: 100 }),
  repo({ name: 'Tan-Rafael', description: 'profile', language: null }),
  repo({ name: 'py-tools', description: 'Utility scripts', language: 'Python', topics: ['tools', 'ml'], stars: 1, pushedAt: '2026-10-01T00:00:00Z' }),
];

const base = { repos, pinnedNames: ['py-tools'], hiddenNames: ['Tan-Rafael'], manual: [] as Project[], samples: sampleProjects, showSamples: true };

describe('buildProjects', () => {
  it('membuang fork dan repo tersembunyi, menandai yang dipin', () => {
    const list = buildProjects(base);
    expect(list.map((p) => p.title).sort()).toEqual(['neural-notes', 'py-tools', 'web-bits']);
    expect(list.find((p) => p.title === 'py-tools')?.pinned).toBe(true);
  });
  it('memakai kartu contoh hanya bila tidak ada proyek nyata dan showSamples menyala', () => {
    expect(buildProjects({ ...base, repos: [] })).toHaveLength(sampleProjects.length);
    expect(buildProjects({ ...base, repos: [], showSamples: false })).toHaveLength(0);
    expect(buildProjects({ ...base, repos: null }).every((p) => p.origin === 'sample')).toBe(true);
  });
  it('proyek manual dihitung sebagai proyek nyata', () => {
    const manual: Project = { ...sampleProjects[0]!, id: 'm1', title: 'Manual', origin: 'manual', sample: false };
    const list = buildProjects({ ...base, repos: [], manual: [manual] });
    expect(list.map((p) => p.id)).toEqual(['m1']);
  });
});

describe('filterProjects', () => {
  const list = buildProjects(base);
  it('urutan pinned: dipin dulu, lalu bintang', () => {
    expect(filterProjects(list, emptyFilter, 'en').map((p) => p.title)).toEqual(['py-tools', 'web-bits', 'neural-notes']);
  });
  it('urutan stars dan recent', () => {
    expect(filterProjects(list, { ...emptyFilter, sort: 'stars' }, 'en').map((p) => p.title)).toEqual(['web-bits', 'neural-notes', 'py-tools']);
    expect(filterProjects(list, { ...emptyFilter, sort: 'recent' }, 'en').map((p) => p.title)).toEqual(['web-bits', 'neural-notes', 'py-tools']);
  });
  it('filter bahasa dan topik digabung (AND)', () => {
    expect(filterProjects(list, { ...emptyFilter, language: 'Python' }, 'en')).toHaveLength(2);
    expect(filterProjects(list, { ...emptyFilter, language: 'Python', topic: 'tools' }, 'en').map((p) => p.title)).toEqual(['py-tools']);
    expect(filterProjects(list, { ...emptyFilter, language: 'TypeScript', topic: 'ml' }, 'en')).toHaveLength(0);
  });
  it('pencarian tanpa membedakan huruf besar/kecil dan aksen, semua kata harus cocok', () => {
    expect(filterProjects(list, { ...emptyFilter, query: 'NEURAL network' }, 'en').map((p) => p.title)).toEqual(['neural-notes']);
    expect(filterProjects(list, { ...emptyFilter, query: 'scripts utility' }, 'en').map((p) => p.title)).toEqual(['py-tools']);
    expect(filterProjects(list, { ...emptyFilter, query: 'zzz' }, 'en')).toHaveLength(0);
    expect(filterProjects(list, { ...emptyFilter, query: 'ML' }, 'en')).toHaveLength(2);
  });
  it('deskripsi dwibahasa dicari pada bahasa aktif', () => {
    const s = buildProjects({ ...base, repos: [] });
    expect(filterProjects(s, { ...emptyFilter, query: 'unggulan' }, 'id').length).toBeGreaterThan(0);
    expect(filterProjects(s, { ...emptyFilter, query: 'unggulan' }, 'en')).toHaveLength(0);
  });
});

describe('facets, slug, cari, aktivitas', () => {
  const list = buildProjects(base);
  it('facet menghitung bahasa dan topik', () => {
    const f = facets(list);
    expect(f.languages[0]).toEqual({ name: 'Python', count: 2 });
    expect(f.topics.find((t) => t.name === 'ml')?.count).toBe(2);
  });
  it('slug dan findProject', () => {
    expect(projectSlug({ ...list[0]!, title: 'Neural Notes!' })).toBe('neural-notes');
    expect(findProject(list, 'neural-notes')?.title).toBe('neural-notes');
    expect(findProject(list, 'PY-TOOLS')?.title).toBe('py-tools');
    expect(findProject(list, 'web')?.title).toBe('web-bits');
    expect(findProject(list, 'zzz')).toBeUndefined();
    expect(findProject(list, '')).toBeUndefined();
  });
  it('toSceneActivity menormalkan ke 0..1 dan 84 nilai', () => {
    expect(toSceneActivity(null)).toBeNull();
    const weeks = Array.from({ length: 12 }, (_, w) => Array.from({ length: 7 }, (_, d) => (w === 11 && d === 6 ? 10 : 2)));
    const v = toSceneActivity({ weeks, total: 0, source: 'events', from: '', to: '' })!;
    expect(v).toHaveLength(84);
    expect(Math.max(...v)).toBe(1);
    expect(v[0]).toBeCloseTo(0.2, 6);
  });
});
