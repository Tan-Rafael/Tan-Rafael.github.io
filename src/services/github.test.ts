import { describe, expect, it } from 'vitest';
import { loadGithub, needsBackgroundRefresh, snapshotFetcher } from './github';
import { buildData, normalizeRepos, normalizeUser, type GhData } from './githubCore';
import { NOW, memoryStorage, mockFetch, rawRepo, rawUser } from '../test/ghFixtures';

const HOUR = 3_600_000;
const data = (at: number, repos = [rawRepo('a')], login = 'Tan-Rafael'): GhData =>
  buildData(normalizeUser(rawUser({ login })), normalizeRepos(repos), null, at);

const liveRoutes = (repos = [rawRepo('live-repo')]) =>
  [
    ['/events/public', { body: [] }],
    ['/repos', { body: repos }],
    ['/users/Tan-Rafael', { body: rawUser() }],
  ] as Array<[string, { body: unknown }]>;

const KEY = 'gh3d:v1:tan-rafael';
const cacheOf = (d: GhData, savedAt: number) => JSON.stringify({ savedAt, data: d });

describe('loadGithub', () => {
  it('cache segar dipakai tanpa memanggil jaringan', async () => {
    const m = mockFetch([]);
    const storage = memoryStorage({ [KEY]: cacheOf(data(NOW - HOUR), NOW - 5 * 60_000) });
    const s = await loadGithub({ fetchFn: m.fn, storage, now: NOW });
    expect(s).toMatchObject({ status: 'ready', source: 'cache', stale: false });
    expect(m.calls).toHaveLength(0);
  });

  it('snapshot yang masih berumur wajar dipakai dan disimpan ke cache', async () => {
    const m = mockFetch([]);
    const storage = memoryStorage();
    const snap = data(NOW - 3 * HOUR);
    const s = await loadGithub({ fetchFn: m.fn, snapshotFn: async () => snap, storage, now: NOW });
    expect(s).toMatchObject({ status: 'ready', source: 'snapshot', stale: false });
    expect(m.calls).toHaveLength(0);
    expect(storage.dump()[KEY]).toBeDefined();
  });

  it('snapshot milik pengguna lain atau rusak diabaikan', async () => {
    const m = mockFetch(liveRoutes());
    const other = data(NOW - HOUR, [rawRepo('x')], 'orang-lain');
    const s = await loadGithub({ fetchFn: m.fn, snapshotFn: async () => other, storage: memoryStorage(), now: NOW });
    expect(s.source).toBe('live');
    const s2 = await loadGithub({ fetchFn: m.fn, snapshotFn: async () => ({ junk: true }), storage: memoryStorage(), now: NOW });
    expect(s2.source).toBe('live');
  });

  it('tanpa cache dan snapshot: ambil langsung dari API dan tulis cache', async () => {
    const m = mockFetch(liveRoutes());
    const storage = memoryStorage();
    const s = await loadGithub({ fetchFn: m.fn, snapshotFn: async () => null, storage, now: NOW });
    expect(s).toMatchObject({ status: 'ready', source: 'live', stale: false });
    expect(s.data?.repos[0]?.name).toBe('live-repo');
    expect(JSON.parse(storage.dump()[KEY] as string).savedAt).toBe(NOW);
  });

  it('snapshot kedaluwarsa + API sukses: memakai live', async () => {
    const m = mockFetch(liveRoutes());
    const s = await loadGithub({ fetchFn: m.fn, snapshotFn: async () => data(NOW - 72 * HOUR), storage: memoryStorage(), now: NOW });
    expect(s.source).toBe('live');
  });

  it('akun tanpa repo publik menghasilkan status empty', async () => {
    const m = mockFetch(liveRoutes([]));
    const s = await loadGithub({ fetchFn: m.fn, storage: memoryStorage(), now: NOW });
    expect(s.status).toBe('empty');
    expect(s.data?.repos).toEqual([]);
  });

  it('hanya fork juga dianggap empty', async () => {
    const m = mockFetch(liveRoutes([rawRepo('f', { fork: true })]));
    expect((await loadGithub({ fetchFn: m.fn, storage: memoryStorage(), now: NOW })).status).toBe('empty');
  });

  it('batas laju + data lama: tampilkan data lama bertanda stale lengkap dengan resetAt', async () => {
    const m = mockFetch([['/users/Tan-Rafael', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' } }]]);
    const storage = memoryStorage({ [KEY]: cacheOf(data(NOW - 5 * HOUR), NOW - 2 * HOUR) });
    const s = await loadGithub({ fetchFn: m.fn, storage, now: NOW });
    expect(s).toMatchObject({ status: 'ready', source: 'cache', stale: true, resetAt: 1_800_000_000_000 });
    expect(s.error?.kind).toBe('ratelimit');
  });

  it('batas laju tanpa data lama: ratelimited', async () => {
    const m = mockFetch([['/users/Tan-Rafael', { status: 429, headers: { 'retry-after': '120' } }]]);
    const s = await loadGithub({ fetchFn: m.fn, storage: memoryStorage(), now: NOW });
    expect(s).toMatchObject({ status: 'ratelimited', data: null, resetAt: NOW + 120_000 });
  });

  it('jaringan gagal tanpa data lama: error; dengan snapshot tua: snapshot stale', async () => {
    const m = mockFetch([['/users/', { throws: new TypeError('offline') }]]);
    const e = await loadGithub({ fetchFn: m.fn, storage: memoryStorage(), now: NOW });
    expect(e).toMatchObject({ status: 'error', data: null });
    expect(e.error?.kind).toBe('network');
    const old = await loadGithub({ fetchFn: m.fn, snapshotFn: async () => data(NOW - 100 * HOUR), storage: memoryStorage(), now: NOW });
    expect(old).toMatchObject({ status: 'ready', source: 'snapshot', stale: true });
  });

  it('memilih fallback paling baru bila snapshot dan cache sama-sama tua', async () => {
    const m = mockFetch([['/users/', { status: 500 }]]);
    const storage = memoryStorage({ [KEY]: cacheOf(data(NOW - 80 * HOUR, [rawRepo('dari-cache')]), NOW - 70 * HOUR) });
    const s = await loadGithub({ fetchFn: m.fn, snapshotFn: async () => data(NOW - 60 * HOUR, [rawRepo('dari-snapshot')]), storage, now: NOW });
    expect(s.source).toBe('snapshot');
    expect(s.data?.repos[0]?.name).toBe('dari-snapshot');
  });

  it('storage yang melempar galat tidak merusak alur', async () => {
    const m = mockFetch(liveRoutes());
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const s = await loadGithub({ fetchFn: m.fn, storage: broken, now: NOW });
    expect(s.status).toBe('ready');
  });
});

describe('needsBackgroundRefresh & snapshotFetcher', () => {
  it('menyegarkan diam-diam hanya untuk snapshot yang lebih tua dari 6 jam', async () => {
    const st = (age: number) => ({ status: 'ready' as const, data: data(NOW - age), source: 'snapshot' as const, stale: false, error: null, resetAt: null });
    expect(needsBackgroundRefresh(st(2 * HOUR), NOW)).toBe(false);
    expect(needsBackgroundRefresh(st(7 * HOUR), NOW)).toBe(true);
    expect(needsBackgroundRefresh({ ...st(7 * HOUR), source: 'live' }, NOW)).toBe(false);
  });
  it('snapshotFetcher memakai base path dan mengembalikan null untuk 404 atau galat', async () => {
    const m = mockFetch([['/repo/data/github.json', { body: { ok: 1 } }]]);
    expect(await snapshotFetcher('/repo/', m.fn)()).toEqual({ ok: 1 });
    expect(m.calls[0]).toBe('/repo/data/github.json');
    expect(await snapshotFetcher('/lain/', m.fn)()).toBeNull();
    const boom = mockFetch([['data/github.json', { throws: new Error('x') }]]);
    expect(await snapshotFetcher('/', boom.fn)()).toBeNull();
  });
});
