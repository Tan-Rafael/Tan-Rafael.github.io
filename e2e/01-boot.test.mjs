import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startPreview, launch, openPage, hOverflow, IDS, ROOT } from './helpers.mjs';

let server, browser;
before(async () => {
  server = await startPreview();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
});

test('situs memuat tanpa error konsol, scene siap, efek aktif, 9 seksi berurutan', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    assert.deepEqual(page.problems, [], 'tidak boleh ada error/peringatan konsol');
    const st = await page.evaluate(() => ({ scene: document.documentElement.dataset.scene, fx: document.documentElement.dataset.fx, lang: document.documentElement.lang, theme: document.documentElement.dataset.theme }));
    assert.equal(st.scene, 'ready');
    assert.equal(st.fx, 'on');
    assert.equal(st.lang, 'id');
    assert.equal(st.theme, 'dark');
    const ids = await page.$$eval('main > section[data-k]', (els) => els.map((e) => e.id));
    assert.deepEqual(ids, IDS);
    await page.getByRole('heading', { level: 1, name: 'Chen Cai Lian' }).waitFor();
    assert.ok((await hOverflow(page)) <= 0, 'tidak boleh ada scroll horizontal');
    const canvases = await page.$$eval('canvas', (c) => c.length);
    assert.ok(canvases >= 3, `scene, hologram, laser: ${canvases} kanvas`);
  } finally {
    await ctx.close();
  }
});

test('three.js dimuat belakangan sebagai chunk terpisah dan bundle awal kecil', async () => {
  const assets = fs.readdirSync(path.join(ROOT, 'dist/assets'));
  const entry = assets.find((f) => /^index-.*\.js$/.test(f));
  const scene = assets.find((f) => /^scene-.*\.js$/.test(f));
  assert.ok(entry && scene, 'harus ada chunk index dan scene terpisah');
  const kb = (f) => fs.statSync(path.join(ROOT, 'dist/assets', f)).size / 1024;
  assert.ok(kb(entry) < 400, `bundle awal ${kb(entry).toFixed(0)} KB harus < 400 KB`);
  assert.ok(kb(scene) > 300, 'chunk scene berisi three.js');
  const { ctx, page } = await openPage(browser, server.url);
  try {
    const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
    assert.ok(loaded.some((n) => /assets\/scene-.*\.js/.test(n)), 'chunk scene dimuat setelah halaman');
  } finally {
    await ctx.close();
  }
});

test('metadata SEO, Open Graph, JSON-LD, robots dan sitemap', async () => {
  const { ctx, page } = await openPage(browser, server.url, { wait: false });
  try {
    const m = await page.evaluate(() => {
      const q = (s, a = 'content') => document.querySelector(s)?.getAttribute(a) ?? null;
      return {
        title: document.title,
        description: q('meta[name=description]'),
        canonical: q('link[rel=canonical]', 'href'),
        ogTitle: q('meta[property="og:title"]'),
        ogImage: q('meta[property="og:image"]'),
        ogType: q('meta[property="og:type"]'),
        twitter: q('meta[name="twitter:card"]'),
        jsonld: document.querySelector('script[type="application/ld+json"]')?.textContent ?? '',
        icon: q('link[rel=icon]', 'href'),
        viewport: q('meta[name=viewport]'),
        html: document.documentElement.outerHTML,
      };
    });
    assert.equal(m.title, 'Chen Cai Lian | Portfolio 3D');
    assert.match(m.description, /Chen Cai Lian/);
    assert.match(m.canonical, /^https:\/\/tan-rafael\.github\.io\/$/);
    assert.equal(m.ogTitle, m.title);
    assert.match(m.ogImage, /^https:\/\/tan-rafael\.github\.io\/og\.png$/);
    assert.equal(m.ogType, 'website');
    assert.equal(m.twitter, 'summary_large_image');
    assert.match(m.viewport, /viewport-fit=cover/);
    const ld = JSON.parse(m.jsonld);
    assert.equal(ld['@type'], 'Person');
    assert.equal(ld.name, 'Chen Cai Lian');
    assert.deepEqual(ld.sameAs, ['https://github.com/Tan-Rafael']);
    assert.ok(!/__[A-Z_]+__/.test(m.html), 'tidak boleh ada token __XYZ__ yang belum diganti');
    const robots = await (await fetch(server.url + 'robots.txt')).text();
    assert.match(robots, /Sitemap: https:\/\/tan-rafael\.github\.io\/sitemap\.xml/);
    const sitemap = await (await fetch(server.url + 'sitemap.xml')).text();
    assert.match(sitemap, /<loc>https:\/\/tan-rafael\.github\.io\/<\/loc>/);
    const fav = await fetch(new URL(m.icon, server.url));
    assert.equal(fav.status, 200);
  } finally {
    await ctx.close();
  }
});

test('halaman tanpa JavaScript tetap menampilkan nama dan tautan GitHub', async () => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  try {
    await page.goto(server.url);
    const text = await page.locator('body').innerText();
    assert.match(text, /Chen Cai Lian/);
    assert.match(text, /github\.com\/Tan-Rafael/);
  } finally {
    await ctx.close();
  }
});
