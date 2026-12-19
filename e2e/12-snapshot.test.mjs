// Jalur data build-time: skrip scripts/fetch-github.ts (proses sungguhan) -> data/github.json -> situs di browser.
// API GitHub ditiru oleh server HTTP lokal, jadi uji ini tidak butuh jaringan dan tidak memakai token sungguhan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startPreview, launch, openPage, GH, ROOT } from './helpers.mjs';

const OUT = 'dist-snap';
const FAKE_TOKEN = 'ghs_TOKEN_PALSU_UNTUK_UJI_1234567890';
const tsxCli = createRequire(import.meta.url).resolve('tsx/cli');

let api, apiUrl, browser, work, snapFile;
const apiCalls = [];

const cleanEnv = () => {
  const env = { ...process.env, NO_PROXY: '127.0.0.1,localhost' };
  delete env.GITHUB_TOKEN;
  delete env.GH_TOKEN;
  delete env.NODE_USE_ENV_PROXY;
  return env;
};
/**
 * Menjalankan skrip sebagai proses anak. HARUS asinkron: server API tiruan hidup di proses uji ini, sehingga
 * spawnSync akan membekukan event loop dan membuat skrip menunggu balasan yang tidak pernah dikirim (deadlock).
 */
const cli = (args, extraEnv = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [tsxCli, path.join(ROOT, 'scripts/fetch-github.ts'), ...args], { cwd: ROOT, env: { ...cleanEnv(), ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => child.kill('SIGTERM'), 60000);
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      resolve({ status: signal ? `dihentikan (${signal})` : status, stdout, stderr });
    });
  });

before(async () => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-snap-'));
  snapFile = path.join(work, 'data', 'github.json');
  api = http.createServer((req, res) => {
    apiCalls.push({ method: req.method, url: req.url, auth: req.headers.authorization ?? null });
    const u = new URL(req.url, 'http://x');
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (u.pathname === '/users/Tan-Rafael') return json(200, GH.user);
    if (u.pathname === '/users/Tan-Rafael/repos') return json(200, GH.repos());
    if (u.pathname === '/users/Tan-Rafael/events/public') return json(200, GH.events());
    return json(404, { message: 'Not Found' });
  });
  await new Promise((r) => api.listen(0, '127.0.0.1', r));
  apiUrl = `http://127.0.0.1:${api.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await new Promise((r) => (api ? api.close(r) : r()));
  fs.rmSync(work, { recursive: true, force: true });
  fs.rmSync(path.join(ROOT, OUT), { recursive: true, force: true });
});

test('skrip: menulis snapshot valid tanpa token (REST publik, tanpa GraphQL)', { timeout: 90000 }, async () => {
  const r = await cli(['--api-base', apiUrl, '--out', snapFile]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Snapshot ditulis/);
  assert.match(r.stdout, /tanpa token/);
  const data = JSON.parse(fs.readFileSync(snapFile, 'utf8'));
  assert.equal(data.user.login, 'Tan-Rafael');
  assert.equal(data.repos.length, 5, 'semua repo publik disimpan; penyaringan dilakukan situs');
  assert.ok(data.languages.length >= 1);
  assert.equal(data.activity.source, 'events');
  assert.ok(!apiCalls.some((c) => c.url === '/graphql'), 'tanpa token tidak memanggil GraphQL');
  assert.ok(apiCalls.every((c) => c.auth === null), 'tanpa token tidak mengirim Authorization');
});

test('skrip: dengan token, header dikirim ke API tetapi token tidak bocor ke berkas, stdout, atau stderr', { timeout: 90000 }, async () => {
  const out = path.join(work, 'token', 'github.json');
  const before = apiCalls.length;
  const r = await cli(['--api-base', apiUrl, '--out', out], { GITHUB_TOKEN: FAKE_TOKEN });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const mine = apiCalls.slice(before);
  assert.ok(mine.some((c) => c.auth === `Bearer ${FAKE_TOKEN}`), 'token dikirim ke API');
  assert.ok(mine.some((c) => c.url === '/graphql'), 'GraphQL dicoba (tiruan membalas 404, skrip harus turun ke peristiwa publik)');
  assert.match(r.stdout, /dengan token/);
  assert.match(r.stdout, /Catatan: kalender kontribusi gagal/);
  for (const text of [fs.readFileSync(out, 'utf8'), r.stdout, r.stderr]) assert.ok(!text.includes(FAKE_TOKEN), 'token tidak boleh muncul');
  assert.equal(JSON.parse(fs.readFileSync(out, 'utf8')).activity.source, 'events');
});

test('skrip: salah ketik pengguna selalu gagal (kode 1); jaringan putus tidak mematahkan build (kode 0)', { timeout: 150000 }, async () => {
  const typo = await cli(['--api-base', apiUrl, '--user', 'Tidak-Ada-Pengguna', '--out', path.join(work, 'typo.json')]);
  assert.equal(typo.status, 1, typo.stdout + typo.stderr);
  assert.match(typo.stderr, /\(notfound\)/);
  assert.ok(!fs.existsSync(path.join(work, 'typo.json')));

  const down = await cli(['--api-base', 'http://127.0.0.1:1', '--out', path.join(work, 'down.json')]);
  assert.equal(down.status, 0, down.stdout + down.stderr);
  assert.match(down.stdout, /\(network\)/);
  assert.match(down.stdout, /memakai API langsung/);
  assert.ok(!fs.existsSync(path.join(work, 'down.json')));

  const strict = await cli(['--api-base', 'http://127.0.0.1:1', '--out', path.join(work, 'down.json'), '--strict']);
  assert.equal(strict.status, 1);
});

test('situs: snapshot hasil skrip dipakai langsung, tanpa memanggil API GitHub, walau API langsung tidak terjangkau', { timeout: 180000 }, async () => {
  assert.ok(fs.existsSync(snapFile), 'butuh snapshot dari uji pertama');
  const build = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', OUT, '--emptyOutDir'], { cwd: ROOT, env: cleanEnv(), encoding: 'utf8' });
  assert.equal(build.status, 0, build.stdout + build.stderr);
  // snapshot disalin ke hasil build (bukan ke public/) supaya tidak ada sisa data uji yang bisa ikut ter-deploy
  fs.mkdirSync(path.join(ROOT, OUT, 'data'), { recursive: true });
  fs.copyFileSync(snapFile, path.join(ROOT, OUT, 'data', 'github.json'));

  const server = await startPreview({ dir: OUT });
  const { ctx, page, gh } = await openPage(browser, server.url, { github: 'offline' });
  try {
    await page.locator('#projects .card__title', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    await page.locator('#github .status').getByText(/Snapshot tersimpan/).waitFor({ timeout: 20000 });
    assert.equal(await page.locator('#github .stats > div').count(), 3);
    const titles = (await page.locator('#projects .card__title').allInnerTexts()).map((t) => t.trim());
    assert.deepEqual(titles, ['neuro-notes', 'snake-lab', 'inventaris'], 'repo fork dan repo profil tersaring seperti biasa');
    assert.deepEqual(gh.calls, [], 'snapshot segar: halaman tidak perlu memanggil api.github.com');
    assert.equal(await page.locator('#github').getByRole('button', { name: 'Coba lagi' }).count(), 0);
    const entry = await page.evaluate(() => performance.getEntriesByType('resource').find((e) => e.name.endsWith('/data/github.json'))?.responseStatus);
    assert.equal(entry, 200, 'data/github.json disajikan');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
    server.stop();
  }
});
