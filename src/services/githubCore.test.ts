import { describe, expect, it } from 'vitest';
import {
  GhError,
  activityFromContributions,
  activityFromEvents,
  aggregateLanguages,
  aggregateTotals,
  buildWeeks,
  fetchLive,
  isGhData,
  normalizeRepos,
  normalizeUser,
  parseRateLimit,
} from './githubCore';
import { NOW, mockFetch, rawRepo, rawUser } from '../test/ghFixtures';

describe('normalizeUser / normalizeRepos', () => {
  it('memetakan field API ke bentuk internal', () => {
    const u = normalizeUser(rawUser());
    expect(u).toMatchObject({ login: 'Tan-Rafael', name: 'Chen Cai Lian', followers: 3, publicRepos: 2 });
  });
  it('menolak respons tanpa login', () => {
    expect(() => normalizeUser({ message: 'Not Found' })).toThrow(GhError);
    expect(() => normalizeUser(null)).toThrow(GhError);
  });
  it('melewati entri repo yang rusak dan menolak non-array', () => {
    const repos = normalizeRepos([rawRepo('a'), null, { x: 1 }, rawRepo('b', { topics: ['x', 3] })]);
    expect(repos.map((r) => r.name)).toEqual(['a', 'b']);
    expect(repos[1]?.topics).toEqual(['x']);
    expect(() => normalizeRepos({})).toThrow(GhError);
  });
});

describe('agregasi', () => {
  const repos = normalizeRepos([
    rawRepo('a', { language: 'Python', stargazers_count: 5 }),
    rawRepo('b', { language: 'Python', forks_count: 2 }),
    rawRepo('c', { language: 'TypeScript' }),
    rawRepo('d', { language: 'Go', fork: true, stargazers_count: 99 }),
    rawRepo('e', { language: null }),
  ]);
  it('bahasa: fork dan tanpa bahasa tidak dihitung, urut menurun, pembagi benar', () => {
    const l = aggregateLanguages(repos);
    expect(l.map((x) => x.name)).toEqual(['Python', 'TypeScript']);
    expect(l[0]?.share).toBeCloseTo(2 / 3);
    expect(l.reduce((a, b) => a + b.share, 0)).toBeCloseTo(1);
  });
  it('total mengabaikan fork', () => {
    expect(aggregateTotals(repos)).toEqual({ repos: 4, stars: 5 + 2 + 2 + 2, forks: 1 + 2 + 1 + 1 });
  });
  it('tanpa repo berbahasa menghasilkan daftar kosong', () => {
    expect(aggregateLanguages([])).toEqual([]);
  });
});

describe('aktivitas 12 minggu', () => {
  it('menyusun 12 kolom x 7 hari, hari depan bernilai 0', () => {
    // NOW = Sabtu 2026-12-12, jadi seluruh minggu terakhir sudah lewat atau hari ini.
    const a = buildWeeks(new Map([['2026-12-12', 4], ['2026-12-06', 2]]), NOW);
    expect(a.weeks).toHaveLength(12);
    expect(a.weeks.every((w) => w.length === 7)).toBe(true);
    expect(a.weeks[11]?.[6]).toBe(4); // Sabtu terakhir
    expect(a.weeks[11]?.[0]).toBe(2); // Minggu 6 Des
    expect(a.total).toBe(6);
    expect(a.to).toBe('2026-12-12');
    expect(a.from).toBe('2026-09-20');
  });
  it('hari setelah "sekarang" di minggu berjalan tidak dihitung', () => {
    const wed = Date.parse('2026-12-09T10:00:00Z');
    const a = buildWeeks(new Map([['2026-12-10', 9], ['2026-12-09', 1]]), wed);
    expect(a.weeks[11]?.slice(4)).toEqual([0, 0, 0]);
    expect(a.total).toBe(1);
  });
  it('event: PushEvent memakai jumlah commit, WatchEvent diabaikan', () => {
    const a = activityFromEvents(
      [
        { type: 'PushEvent', created_at: '2026-12-11T01:00:00Z', payload: { size: 3 } },
        { type: 'PushEvent', created_at: '2026-12-11T05:00:00Z', payload: { commits: [{}, {}] } },
        { type: 'WatchEvent', created_at: '2026-12-11T06:00:00Z', payload: {} },
        { type: 'IssuesEvent', created_at: 'bukan-tanggal', payload: {} },
        'x',
      ],
      NOW,
    );
    expect(a?.total).toBe(5);
    expect(a?.source).toBe('events');
    expect(activityFromEvents({}, NOW)).toBeNull();
  });
  it('kalender kontribusi ditandai sumber contributions', () => {
    const a = activityFromContributions([{ date: '2026-12-10', count: 7 }], NOW);
    expect(a.source).toBe('contributions');
    expect(a.total).toBe(7);
  });
});

describe('parseRateLimit', () => {
  const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });
  it('membaca sisa kuota dan waktu reset (detik ke ms)', () => {
    expect(parseRateLimit(h({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' }), NOW)).toEqual({ remaining: 0, resetAt: 1_800_000_000_000 });
  });
  it('memakai retry-after bila tidak ada reset', () => {
    expect(parseRateLimit(h({ 'retry-after': '60' }), NOW).resetAt).toBe(NOW + 60_000);
  });
  it('header kosong menghasilkan null', () => {
    expect(parseRateLimit(h({}), NOW)).toEqual({ remaining: null, resetAt: null });
  });
});

describe('fetchLive', () => {
  const ok = (body: unknown) => ({ body });
  it('berhasil: pengguna, repo terurut dari yang terbaru, aktivitas terisi', async () => {
    const { fn, calls } = mockFetch([
      ['/events/public', ok([{ type: 'PushEvent', created_at: '2026-12-11T00:00:00Z', payload: { size: 2 } }])],
      ['/repos', ok([rawRepo('lama', { pushed_at: '2025-01-01T00:00:00Z' }), rawRepo('baru', { pushed_at: '2026-12-01T00:00:00Z' })])],
      ['/users/Tan-Rafael', ok(rawUser())],
    ]);
    const d = await fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW });
    expect(d.repos.map((r) => r.name)).toEqual(['baru', 'lama']);
    expect(d.activity?.total).toBe(2);
    expect(d.totals.repos).toBe(2);
    expect(d.generatedAt).toBe(new Date(NOW).toISOString());
    expect(calls).toHaveLength(3);
  });
  it('mengambil halaman kedua hanya bila halaman pertama penuh (100)', async () => {
    const full = Array.from({ length: 100 }, (_, i) => rawRepo(`r${i}`));
    let page = 0;
    const { fn, calls } = mockFetch([
      ['/events/public', ok([])],
      ['/repos', () => ({ body: ++page === 1 ? full : [rawRepo('terakhir')] })],
      ['/users/Tan-Rafael', ok(rawUser())],
    ]);
    const d = await fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW });
    expect(d.repos).toHaveLength(101);
    expect(calls.filter((c) => c.includes('/repos'))).toHaveLength(2);
  });
  it('kegagalan peristiwa tidak menggagalkan hasil', async () => {
    const { fn } = mockFetch([
      ['/events/public', { status: 500 }],
      ['/repos', ok([rawRepo('a')])],
      ['/users/Tan-Rafael', ok(rawUser())],
    ]);
    const d = await fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW });
    expect(d.activity).toBeNull();
    expect(d.repos).toHaveLength(1);
  });
  it('404 pengguna menjadi notfound', async () => {
    const { fn } = mockFetch([['/users/Tan-Rafael', { status: 404, body: { message: 'Not Found' } }]]);
    await expect(fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW })).rejects.toMatchObject({ kind: 'notfound', status: 404 });
  });
  it('403 dengan kuota 0 menjadi ratelimit dan membawa resetAt', async () => {
    const { fn } = mockFetch([['/users/Tan-Rafael', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' } }]]);
    await expect(fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW })).rejects.toMatchObject({ kind: 'ratelimit', resetAt: 1_800_000_000_000 });
  });
  it('429 menjadi ratelimit', async () => {
    const { fn } = mockFetch([['/users/Tan-Rafael', { status: 429, headers: { 'retry-after': '30' } }]]);
    await expect(fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW })).rejects.toMatchObject({ kind: 'ratelimit', resetAt: NOW + 30_000 });
  });
  it('403 biasa (bukan batas laju) menjadi http', async () => {
    const { fn } = mockFetch([['/users/Tan-Rafael', { status: 403 }]]);
    await expect(fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW })).rejects.toMatchObject({ kind: 'http', status: 403 });
  });
  it('jaringan putus menjadi network, JSON rusak menjadi parse', async () => {
    const a = mockFetch([['/users/', { throws: new TypeError('Failed to fetch') }]]);
    await expect(fetchLive({ username: 'x', fetchFn: a.fn, now: NOW })).rejects.toMatchObject({ kind: 'network' });
    const b = mockFetch([['/users/', { badJson: true }]]);
    await expect(fetchLive({ username: 'x', fetchFn: b.fn, now: NOW })).rejects.toMatchObject({ kind: 'parse' });
  });
  it('token hanya dikirim bila diberikan (skrip Node), tidak pernah secara default', async () => {
    const seen: Array<Record<string, string> | undefined> = [];
    const fn: Parameters<typeof fetchLive>[0]['fetchFn'] = async (url, init) => {
      seen.push(init?.headers);
      const body = url.includes('/repos') ? [] : url.includes('/events') ? [] : rawUser();
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => body };
    };
    await fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW });
    expect(seen.every((h) => h && !('Authorization' in h))).toBe(true);
    seen.length = 0;
    await fetchLive({ username: 'Tan-Rafael', fetchFn: fn, now: NOW, token: 't0k3n' });
    expect(seen.every((h) => h?.Authorization === 'Bearer t0k3n')).toBe(true);
  });
});

describe('isGhData', () => {
  const valid = {
    user: normalizeUser(rawUser()),
    repos: normalizeRepos([rawRepo('a')]),
    languages: [],
    totals: { repos: 1, stars: 0, forks: 0 },
    activity: null,
    generatedAt: new Date(NOW).toISOString(),
  };
  it('menerima bentuk valid', () => expect(isGhData(valid)).toBe(true));
  it('menolak bentuk rusak', () => {
    expect(isGhData(null)).toBe(false);
    expect(isGhData({ ...valid, generatedAt: 'kemarin' })).toBe(false);
    expect(isGhData({ ...valid, repos: [{ x: 1 }] })).toBe(false);
    expect(isGhData({ ...valid, user: {} })).toBe(false);
  });
});
