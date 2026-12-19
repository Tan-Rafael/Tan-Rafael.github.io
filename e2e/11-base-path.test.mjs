// Situs proyek GitHub Pages hidup di sub-path (https://<user>.github.io/<repo>/). Uji ini membangun situs dengan
// base "/portfolio/" lalu memeriksa di browser sungguhan bahwa semuanya tetap berjalan, dan memeriksa metadata SEO.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { startPreview, launch, openPage, waitS, ROOT } from './helpers.mjs';

const BASE = '/portfolio/';
const SITE = 'https://example.github.io';
const OUT = 'dist-base';
const outPath = (...p) => path.join(ROOT, OUT, ...p);
const rootPath = (...p) => path.join(ROOT, 'dist', ...p);
const tsxCli = createRequire(import.meta.url).resolve('tsx/cli');

let server, browser;

before(async () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', OUT, '--emptyOutDir'], {
    cwd: ROOT,
    env: { ...process.env, VITE_BASE: BASE, VITE_SITE_URL: SITE, VITE_PYODIDE_BASE: 'pyodide/' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, `build sub-path gagal:\n${r.stdout}\n${r.stderr}`);
  // runtime Pyodide milik sendiri, disalin dengan skrip yang sama seperti yang dipakai di deploy
  const copy = spawnSync(process.execPath, [tsxCli, path.join(ROOT, 'scripts/selfhost-pyodide.ts'), '--out', outPath('pyodide')], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(copy.status, 0, `pyodide:selfhost gagal:\n${copy.stdout}\n${copy.stderr}`);
  server = await startPreview({ dir: OUT, base: BASE });
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
  fs.rmSync(outPath(), { recursive: true, force: true });
});

const meta = (html, attr, key) => {
  const re = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"`, 'i');
  const m = html.match(re);
  return m ? m[1] : null;
};
const link = (html, rel) => {
  const m = html.match(new RegExp(`<link[^>]*rel="${rel}"[^>]*href="([^"]*)"`, 'i'));
  return m ? m[1] : null;
};
const pngSize = (file) => {
  const b = fs.readFileSync(file);
  assert.deepEqual([...b.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${file} bukan PNG`);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), bytes: b.length };
};

test('di sub-path: semua permintaan satu-origin berada di bawah base, tidak ada respons gagal, adegan 3D termuat', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    assert.equal(await page.evaluate(() => document.documentElement.dataset.scene), 'ready');
    const entries = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => ({ url: e.name, status: e.responseStatus })));
    const mine = entries.filter((e) => new URL(e.url).origin === server.origin);
    assert.ok(mine.length >= 6, `harus ada beberapa aset satu-origin, ditemukan ${mine.length}`);
    for (const e of mine) {
      const p = new URL(e.url).pathname;
      assert.ok(p.startsWith(BASE), `permintaan di luar base: ${p}`);
    }
    const failed = mine.filter((e) => e.status >= 400 && !e.url.endsWith(`${BASE}data/github.json`));
    assert.deepEqual(failed, [], 'tidak boleh ada aset yang gagal dimuat');
    assert.ok(
      mine.some((e) => new URL(e.url).pathname.startsWith(`${BASE}assets/scene-`)),
      'berkas adegan 3D dimuat dari /portfolio/assets/',
    );
    // snapshot data GitHub opsional diminta dari lokasi berbase (404 itu normal bila belum dibuat)
    const snap = mine.filter((e) => e.url.endsWith('data/github.json'));
    assert.ok(snap.length >= 1, 'snapshot data GitHub diminta');
    assert.ok(snap.every((e) => new URL(e.url).pathname === `${BASE}data/github.json`), 'snapshot diminta dari /portfolio/data/github.json');
    assert.deepEqual(page.problems, [], 'tidak ada error konsol');
  } finally {
    await ctx.close();
  }
});

test('di sub-path: tautan dalam #github dan muat ulang tetap benar', async () => {
  const { ctx, page } = await openPage(browser, `${server.url}#github`);
  try {
    await waitS(page, 4);
    assert.equal(new URL(page.url()).pathname, BASE);
    assert.equal(await page.evaluate(() => location.hash), '#github');
    await page.reload({ waitUntil: 'load' });
    await waitS(page, 4);
    assert.equal(await page.evaluate(() => location.hash), '#github');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('di sub-path: worker dan runtime Pyodide dimuat dari /portfolio/ (tanpa CDN) dan contoh bawaan berjalan', { timeout: 300000 }, async () => {
  const { ctx, page } = await openPage(browser, server.url); // tanpa tiruan Pyodide: runtime sungguhan dari build ini
  try {
    const cdn = [];
    await ctx.route(/cdn\.jsdelivr\.net/, (route) => {
      cdn.push(route.request().url());
      return route.abort();
    });
    const urls = [];
    ctx.on('request', (r) => urls.push(r.url()));
    await page.evaluate(() => {
      location.hash = '#arcade/python';
    });
    await waitS(page, 6);
    assert.equal(urls.filter((u) => /py-worker\.js|pyodide/.test(u)).length, 0, 'worker dan runtime belum diminta sebelum kode dijalankan');
    await page.getByTestId('py-run').click();
    await page.waitForFunction(() => /output: 0\.7116/.test(document.querySelector('[data-testid=py-out]')?.textContent ?? ''), null, { timeout: 280000 });
    const mine = urls.filter((u) => new URL(u).origin === server.origin);
    assert.ok(mine.includes(`${server.origin}${BASE}py-worker.js`), 'worker dimuat dari /portfolio/py-worker.js');
    for (const f of ['pyodide.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
      assert.ok(mine.includes(`${server.origin}${BASE}pyodide/${f}`), `${f} dimuat dari /portfolio/pyodide/`);
    }
    assert.ok(mine.every((u) => new URL(u).pathname.startsWith(BASE)), 'tidak ada permintaan satu-origin di luar base');
    assert.deepEqual(cdn, [], 'tidak ada permintaan ke CDN');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('metadata SEO memakai URL absolut berbase; og.png berukuran 1200x630 dan ringan', () => {
  const html = fs.readFileSync(outPath('index.html'), 'utf8');
  const page = `${SITE}${BASE}`;
  assert.equal(link(html, 'canonical'), page);
  assert.equal(meta(html, 'property', 'og:url'), page);
  assert.equal(meta(html, 'property', 'og:image'), `${page}og.png`);
  assert.equal(meta(html, 'name', 'twitter:image'), `${page}og.png`);
  assert.equal(link(html, 'icon'), `${BASE}favicon.svg`);
  assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image');
  assert.match(html, /"url": "https:\/\/example\.github\.io\/portfolio\/"/, 'JSON-LD memakai URL berbase');
  assert.doesNotMatch(html, /__[A-Z_]+__/, 'tidak ada penanda yang tertinggal');
  assert.doesNotMatch(html, /tan-rafael\.github\.io/, 'URL bawaan tidak bocor ke build bersitus lain');

  const robots = fs.readFileSync(outPath('robots.txt'), 'utf8');
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, new RegExp(`^Sitemap: ${page.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}sitemap\\.xml$`, 'm'));
  const sitemap = fs.readFileSync(outPath('sitemap.xml'), 'utf8');
  assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]), [page]);

  const img = pngSize(outPath('og.png'));
  assert.equal(img.width, Number(meta(html, 'property', 'og:image:width')));
  assert.equal(img.height, Number(meta(html, 'property', 'og:image:height')));
  assert.deepEqual([img.width, img.height], [1200, 630]);
  assert.ok(img.bytes < 300 * 1024, `og.png harus < 300 KB agar pratinjau WhatsApp andal (sekarang ${(img.bytes / 1024).toFixed(0)} KB)`);
});

test('build akar (dist): canonical ke tan-rafael.github.io tanpa sub-path, tanpa penanda tertinggal', () => {
  assert.ok(fs.existsSync(rootPath('index.html')), 'jalankan "npm run build" dulu');
  const html = fs.readFileSync(rootPath('index.html'), 'utf8');
  assert.equal(link(html, 'canonical'), 'https://tan-rafael.github.io/');
  assert.equal(meta(html, 'property', 'og:image'), 'https://tan-rafael.github.io/og.png');
  assert.equal(link(html, 'icon'), '/favicon.svg');
  assert.doesNotMatch(html, /__[A-Z_]+__/);
  assert.doesNotMatch(html, /\/portfolio\//);
  assert.match(fs.readFileSync(rootPath('robots.txt'), 'utf8'), /^Sitemap: https:\/\/tan-rafael\.github\.io\/sitemap\.xml$/m);
});

const checker = (...args) => spawnSync(process.execPath, [tsxCli, path.join(ROOT, 'scripts/check-base-path.ts'), ...args], { cwd: ROOT, encoding: 'utf8' });

test('pemeriksa base path: lolos untuk dist-base, gagal untuk dist yang dibuat dengan base akar', () => {
  const ok = checker('--dir', OUT, '--base', BASE, '--site', SITE);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /Base path OK/);

  const bad = checker('--dir', 'dist', '--base', BASE);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /BERMASALAH/);
  assert.match(bad.stderr, /mengabaikan base/);

  const rootOk = checker('--dir', 'dist', '--base', '/');
  assert.equal(rootOk.status, 0, rootOk.stdout + rootOk.stderr);
});
