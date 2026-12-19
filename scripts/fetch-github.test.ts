// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs, run, type HttpFn, type RunOptions } from './fetch-github';
import { isGhData } from '../src/services/githubCore';
import { NOW, rawRepo, rawUser } from '../src/test/ghFixtures';
import { siteConfig } from '../src/config/site';

const API = 'https://api.test';
const TOKEN = 'ghs_TOKEN_RAHASIA_1234567890';
const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ghsnap-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  while (dirs.length) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
}
type Mode = { user?: 'ok' | 404 | 500 | 'ratelimit'; graphql?: 'ok' | 'fail' | 'empty' };

/** API GitHub palsu. */
function fakeApi(mode: Mode = {}) {
  const calls: Call[] = [];
  const reply = (status: number, body: unknown, headers: Record<string, string> = {}) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (n: string) => headers[n.toLowerCase()] ?? null },
    json: async () => body,
  });
  const fn: HttpFn = async (url, init) => {
    calls.push({ url, method: init?.method ?? 'GET', headers: init?.headers ?? {} });
    const u = new URL(url);
    if (u.pathname === '/graphql') {
      if (mode.graphql === 'fail') return reply(502, {});
      const days = mode.graphql === 'empty' ? [] : [
        { date: '2026-12-10', contributionCount: 7 },
        { date: '2026-12-11', contributionCount: 2 },
      ];
      return reply(200, { data: { user: { contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays: days }] } } } } });
    }
    if (u.pathname === '/users/Tan-Rafael') {
      if (mode.user === 404) return reply(404, { message: 'Not Found' });
      if (mode.user === 500) return reply(500, {});
      if (mode.user === 'ratelimit') return reply(403, { message: 'rate limit' }, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(NOW / 1000) + 600) });
      return reply(200, rawUser());
    }
    if (u.pathname === '/users/Tan-Rafael/repos') {
      return reply(200, [rawRepo('neuro-notes'), rawRepo('snake-lab', { pushed_at: '2026-12-01T00:00:00Z' }), rawRepo('inventaris', { language: 'Blade', topics: [] })]);
    }
    if (u.pathname === '/users/Tan-Rafael/events/public') {
      return reply(200, [{ type: 'PushEvent', created_at: '2026-12-10T08:00:00Z', payload: { size: 3 } }]);
    }
    return reply(404, {});
  };
  return { fn, calls };
}

const opts = (over: Partial<RunOptions> = {}): RunOptions => ({
  user: 'Tan-Rafael',
  out: path.join(tmp(), 'data', 'github.json'),
  apiBase: API,
  strict: false,
  maxRepoPages: 2,
  now: NOW,
  ...over,
});
const readJson = (f: string): unknown => JSON.parse(fs.readFileSync(f, 'utf8'));

describe('run: berhasil', () => {
  it('tanpa token: menulis snapshot valid dari REST saja, tanpa GraphQL dan tanpa header Authorization', async () => {
    const api = fakeApi();
    const o = opts({ fetchFn: api.fn });
    const r = await run(o);
    expect(r.status).toBe('written');
    expect(r.exitCode).toBe(0);
    const data = readJson(o.out);
    expect(isGhData(data)).toBe(true);
    const d = data as NonNullable<typeof r.data>;
    expect(d.user.login).toBe('Tan-Rafael');
    expect(d.repos.map((x) => x.name)).toEqual(['neuro-notes', 'inventaris', 'snake-lab']); // urut dari yang terakhir di-push
    expect(d.activity?.source).toBe('events');
    expect(d.generatedAt).toBe(new Date(NOW).toISOString());
    expect(api.calls.some((c) => c.url.endsWith('/graphql'))).toBe(false);
    expect(api.calls.every((c) => !('Authorization' in c.headers))).toBe(true);
    expect(r.message).toMatch(/tanpa token/);
  });

  it('dengan token: memakai kalender kontribusi, token tidak muncul di berkas maupun pesan', async () => {
    const api = fakeApi();
    const o = opts({ fetchFn: api.fn, token: TOKEN });
    const r = await run(o);
    expect(r.status).toBe('written');
    const text = fs.readFileSync(o.out, 'utf8');
    expect(text).not.toContain(TOKEN);
    expect(r.message).not.toContain(TOKEN);
    const d = JSON.parse(text);
    expect(d.activity.source).toBe('contributions');
    expect(d.activity.total).toBe(9);
    const gql = api.calls.find((c) => c.url.endsWith('/graphql'));
    expect(gql?.method).toBe('POST');
    expect(gql?.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(api.calls.filter((c) => c.headers.Authorization).every((c) => c.url.startsWith(API))).toBe(true);
    expect(r.message).toMatch(/dengan token/);
  });

  it('GraphQL gagal atau kosong: tetap menulis dengan aktivitas dari peristiwa publik dan mencatatnya', async () => {
    for (const graphql of ['fail', 'empty'] as const) {
      const o = opts({ fetchFn: fakeApi({ graphql }).fn, token: TOKEN });
      const r = await run(o);
      expect(r.status).toBe('written');
      expect(r.exitCode).toBe(0);
      expect((readJson(o.out) as { activity: { source: string } }).activity.source).toBe('events');
      expect(r.message).toMatch(/Catatan: kalender kontribusi/);
    }
  });

  it('membuat folder keluaran bertingkat dan tidak meninggalkan berkas sementara', async () => {
    const root = tmp();
    const o = opts({ out: path.join(root, 'a', 'b', 'github.json'), fetchFn: fakeApi().fn });
    await run(o);
    expect(fs.readdirSync(path.dirname(o.out))).toEqual(['github.json']);
  });
});

describe('run: gagal', () => {
  it('kegagalan sementara: snapshot lama dipertahankan, kode keluar 0 (build tidak patah)', async () => {
    const o = opts({ fetchFn: fakeApi({ user: 500 }).fn });
    fs.mkdirSync(path.dirname(o.out), { recursive: true });
    fs.writeFileSync(o.out, 'SNAPSHOT-LAMA');
    const r = await run(o);
    expect(r.status).toBe('kept');
    expect(r.exitCode).toBe(0);
    expect(r.message).toMatch(/Snapshot lama dipertahankan/);
    expect(fs.readFileSync(o.out, 'utf8')).toBe('SNAPSHOT-LAMA');
    expect(fs.readdirSync(path.dirname(o.out))).toEqual(['github.json']);
  });

  it('tanpa snapshot lama: status failed tetapi kode keluar 0; --strict membuatnya 1', async () => {
    const soft = await run(opts({ fetchFn: fakeApi({ user: 500 }).fn }));
    expect(soft).toMatchObject({ status: 'failed', exitCode: 0 });
    expect(soft.message).toMatch(/memakai API langsung/);
    const strict = await run(opts({ fetchFn: fakeApi({ user: 500 }).fn, strict: true }));
    expect(strict).toMatchObject({ status: 'failed', exitCode: 1 });
  });

  it('batas laju dianggap sementara (kode 0) kecuali --strict', async () => {
    const soft = await run(opts({ fetchFn: fakeApi({ user: 'ratelimit' }).fn }));
    expect(soft.exitCode).toBe(0);
    expect(soft.message).toMatch(/\(ratelimit\)/);
    expect((await run(opts({ fetchFn: fakeApi({ user: 'ratelimit' }).fn, strict: true }))).exitCode).toBe(1);
  });

  it('pengguna tidak ditemukan (salah ketik) selalu gagal dengan kode 1', async () => {
    const r = await run(opts({ fetchFn: fakeApi({ user: 404 }).fn }));
    expect(r.exitCode).toBe(1);
    expect(r.message).toMatch(/\(notfound\)/);
  });

  it('jaringan putus: kode 0, pesan menyebut jenis galat, tidak menulis apa pun', async () => {
    const o = opts({
      fetchFn: async () => {
        throw new Error('ECONNREFUSED');
      },
    });
    const r = await run(o);
    expect(r).toMatchObject({ status: 'failed', exitCode: 0 });
    expect(r.message).toMatch(/\(network\).*ECONNREFUSED/);
    expect(fs.existsSync(o.out)).toBe(false);
  });
});

describe('parseArgs', () => {
  it('bawaan mengikuti src/config/site.ts', () => {
    const a = parseArgs([], {});
    expect(a).toMatchObject({ user: siteConfig.handle, out: 'public/data/github.json', apiBase: siteConfig.apiBase, strict: false, maxRepoPages: siteConfig.github.maxRepoPages });
    expect(a.token).toBeUndefined();
  });

  it('membaca opsi dan token dari lingkungan (GITHUB_TOKEN diutamakan, lalu GH_TOKEN)', () => {
    const a = parseArgs(['--user', 'Lain', '--out', 'x/y.json', '--api-base', 'http://127.0.0.1:9', '--pages', '3', '--strict'], { GITHUB_TOKEN: 'a', GH_TOKEN: 'b' });
    expect(a).toMatchObject({ user: 'Lain', out: 'x/y.json', apiBase: 'http://127.0.0.1:9', maxRepoPages: 3, strict: true, token: 'a' });
    expect(parseArgs([], { GH_TOKEN: 'b' }).token).toBe('b');
    expect(parseArgs([], { GITHUB_TOKEN: '' }).token).toBeUndefined();
  });

  it('token lewat argumen diabaikan (agar tidak bocor di daftar proses atau log)', () => {
    expect(parseArgs(['--token', 'rahasia'], {}).token).toBeUndefined();
  });

  it('--pages yang tidak valid kembali ke 2', () => {
    expect(parseArgs(['--pages', 'abc'], {}).maxRepoPages).toBe(2);
    expect(parseArgs(['--pages', '0'], {}).maxRepoPages).toBe(2);
  });
});
