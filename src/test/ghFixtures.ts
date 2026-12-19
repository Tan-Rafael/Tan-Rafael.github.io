import type { FetchFn } from '../services/githubCore';

export const NOW = Date.parse('2026-12-12T10:00:00Z'); // Sabtu

export function rawUser(over: Record<string, unknown> = {}) {
  return {
    login: 'Tan-Rafael',
    name: 'Chen Cai Lian',
    bio: null,
    avatar_url: 'https://avatars.githubusercontent.com/u/1',
    followers: 3,
    following: 5,
    public_repos: 2,
    created_at: '2022-01-02T00:00:00Z',
    html_url: 'https://github.com/Tan-Rafael',
    ...over,
  };
}

export function rawRepo(name: string, over: Record<string, unknown> = {}) {
  return {
    name,
    full_name: `Tan-Rafael/${name}`,
    description: `Deskripsi ${name}`,
    html_url: `https://github.com/Tan-Rafael/${name}`,
    homepage: null,
    language: 'Python',
    topics: ['python'],
    stargazers_count: 2,
    forks_count: 1,
    pushed_at: '2026-12-10T08:00:00Z',
    created_at: '2025-01-01T00:00:00Z',
    fork: false,
    archived: false,
    ...over,
  };
}

export interface Reply {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  throws?: Error;
  badJson?: boolean;
}

/** fetch palsu: pencocokan berdasarkan potongan URL, pemanggilan dicatat di `calls`. */
export function mockFetch(routes: Array<[string, Reply | (() => Reply)]>) {
  const calls: string[] = [];
  const fn: FetchFn = async (url) => {
    calls.push(url);
    const hit = routes.find(([frag]) => url.includes(frag));
    if (!hit) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}) };
    const r = typeof hit[1] === 'function' ? hit[1]() : hit[1];
    if (r.throws) throw r.throws;
    const status = r.status ?? 200;
    const h = Object.fromEntries(Object.entries(r.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (n: string) => h[n.toLowerCase()] ?? null },
      json: async () => {
        if (r.badJson) throw new SyntaxError('Unexpected token <');
        return r.body ?? {};
      },
    };
  };
  return { fn, calls };
}

export function memoryStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    dump: () => Object.fromEntries(m),
  };
}
