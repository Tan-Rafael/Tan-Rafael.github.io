import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startPreview, launch, openPage, waitS, waitScene, hash, meanDiff, IDS } from './helpers.mjs';

let server, browser;
before(async () => {
  server = await startPreview();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
});

const attr = (page, a) => page.evaluate((x) => document.documentElement.getAttribute(x), a);
const notice = (page) => page.locator('.notice');
/** Apakah berkas adegan 3D (chunk `scene-*.js`) pernah diminta halaman ini. */
const sceneChunkRequested = (page) =>
  page.evaluate(() => performance.getEntriesByType('resource').some((e) => /\/scene-[^/]*\.js/.test(e.name)));
/** Judul tiap seksi harus ada, terlihat dan berisi teks. */
const assertContentReachable = async (page) => {
  for (const id of IDS) {
    const h = page.locator(`#${id} h1, #${id} h2`).first();
    assert.equal((await h.count()) > 0, true, `judul seksi ${id} ada`);
    assert.ok((await h.textContent()).trim().length > 0, `judul seksi ${id} berisi teks`);
  }
};

test('tanpa WebGL: konten penuh tetap berfungsi, ada pemberitahuan yang bisa ditutup, mode intip dinonaktifkan', async () => {
  const { ctx, page } = await openPage(browser, server.url, { noWebgl: true });
  try {
    assert.equal(await attr(page, 'data-scene'), 'nowebgl');
    await notice(page).getByText('Scene 3D tidak tersedia di perangkat ini').waitFor({ state: 'visible' });
    assert.equal(await sceneChunkRequested(page), false, 'berkas adegan 3D tidak diunduh saat WebGL tidak ada');
    await assertContentReachable(page);
    // navigasi dan indikator kemajuan tetap hidup walau adegan tidak ada
    await page.getByTestId('nav-github').click();
    await waitS(page, 4);
    assert.equal(await hash(page), '#github');
    // hologram 2D tetap digambar
    assert.equal(await page.locator('canvas.fx--holo').count(), 1);
    // mode intip dan reset kamera tidak berarti tanpa adegan
    assert.equal(await page.getByTestId('peek').isDisabled(), true);
    await page.keyboard.press('Control+k');
    await page.getByTestId('console-input').fill('intip');
    await page.keyboard.press('Enter');
    await page.locator('.toast.is-on').getByText('Scene 3D tidak tersedia').waitFor();
    assert.equal(await attr(page, 'data-peek'), 'off');
    await page.getByTestId('open-settings').click();
    assert.equal(await page.getByRole('group', { name: 'Pengaturan' }).getByRole('button', { name: 'Reset kamera' }).isDisabled(), true);
    await page.keyboard.press('Escape');
    // pemberitahuan dapat ditutup
    await notice(page).getByRole('button', { name: 'Tutup' }).click();
    await notice(page).waitFor({ state: 'detached' });
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('berkas adegan 3D gagal diunduh: halaman tetap utuh dan jujur soal 3D yang tidak ada', async () => {
  const { ctx, page } = await openPage(browser, server.url, { wait: false });
  try {
    await ctx.route('**/assets/scene-*.js', (route) => route.abort('failed'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.dataset.scene === 'nowebgl', null, { timeout: 20000 });
    await notice(page).getByText('Scene 3D tidak tersedia').waitFor({ state: 'visible' });
    await assertContentReachable(page);
    await page.getByTestId('nav-projects').click();
    await waitS(page, 3);
    assert.equal(await page.getByTestId('peek').isDisabled(), true);
    assert.deepEqual(
      page.problems.filter((p) => !/Failed to load resource|scene-.*\.js|net::ERR_FAILED/.test(p)),
      [],
    );
  } finally {
    await ctx.close();
  }
});

test('konteks WebGL hilang saat berjalan: pemberitahuan muncul, halaman tetap bisa dipakai, muat ulang memulihkannya', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    assert.equal(await attr(page, 'data-scene'), 'ready');
    assert.equal(await sceneChunkRequested(page), true, 'kontrol positif: dengan WebGL, berkas adegan 3D diunduh');
    await page.getByTestId('peek').click();
    assert.equal(await attr(page, 'data-peek'), 'on');
    await page.evaluate(() => {
      const c = document.querySelector('.scene__canvas');
      const gl = c.getContext('webgl2') ?? c.getContext('webgl');
      gl.getExtension('WEBGL_lose_context').loseContext();
    });
    await page.waitForFunction(() => document.documentElement.dataset.scene === 'lost', null, { timeout: 15000 });
    await notice(page).getByText('Konteks grafis hilang').waitFor({ state: 'visible' });
    // mode intip otomatis berakhir agar konten kembali, dan tombolnya nonaktif
    await page.waitForFunction(() => document.documentElement.dataset.peek === 'off');
    assert.equal(await page.getByTestId('peek').isDisabled(), true);
    await assertContentReachable(page);
    await page.getByTestId('nav-about').click();
    await waitS(page, 1);
    assert.deepEqual(page.problems, []);
    await page.reload({ waitUntil: 'load' });
    await waitScene(page);
    assert.equal(await attr(page, 'data-scene'), 'ready');
    assert.equal(await notice(page).count(), 0);
  } finally {
    await ctx.close();
  }
});

test('gerak dikurangi: tanpa animasi, kata langsung terlihat, scroll instan, adegan diam', async () => {
  const { ctx, page } = await openPage(browser, server.url, { reduced: true });
  try {
    assert.equal(await attr(page, 'data-motion'), 'off');
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0, 'tidak ada animasi CSS yang berjalan');
    // semua kata Reveal terlihat tanpa menunggu giliran
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll('.rw')].filter((el) => Number(getComputedStyle(el).opacity) < 0.99 || getComputedStyle(el).visibility === 'hidden').length,
    );
    assert.equal(hidden, 0, 'tidak ada kata yang tersembunyi');
    // judul tidak diacak dan stabil
    const t1 = await page.locator('#hero h1').innerText();
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#hero h1').innerText(), t1);
    // scroll instan: segera setelah klik, posisi sudah sampai
    await page.getByTestId('nav-contact').click();
    await page.waitForTimeout(150);
    const y = await page.evaluate(() => window.scrollY);
    const target = await page.evaluate(() => document.getElementById('contact').getBoundingClientRect().top + window.scrollY);
    assert.ok(Math.abs(y - target) < 40, `scroll instan (y=${Math.round(y)}, target=${Math.round(target)})`);
    // adegan diam: dua tangkapan berselang hampir sama
    await page.waitForTimeout(800);
    const a = await page.screenshot();
    await page.waitForTimeout(700);
    const b = await page.screenshot();
    const d = await meanDiff(page, a, b);
    assert.ok(d < 0.6, `adegan tidak bergerak (selisih ${d.toFixed(3)})`);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('riwayat browser: back dan forward mengikuti tautan hash', async () => {
  const { ctx, page } = await openPage(browser, server.url + '#about');
  try {
    await waitS(page, 1);
    await page.evaluate(() => {
      location.hash = '#github';
    });
    await waitS(page, 4);
    await page.goBack();
    await waitS(page, 1);
    assert.equal(await hash(page), '#about');
    await page.goForward();
    await waitS(page, 4);
    assert.equal(await hash(page), '#github');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('GitHub lambat: halaman langsung bisa dipakai, kartu contoh berlabel memuat, lalu diganti data asli', async () => {
  const { ctx, page } = await openPage(browser, server.url, { wait: false });
  try {
    await ctx.route('https://api.github.com/**', async (route) => {
      await new Promise((r) => setTimeout(r, 4000));
      await route.fallback();
    });
    await page.reload({ waitUntil: 'load' });
    await waitScene(page);
    await page.locator('#projects .note').getByText('Memuat repositori dari GitHub').waitFor();
    assert.equal(await page.locator('#projects .badge', { hasText: 'contoh' }).count() > 0, true);
    await page.locator('#github .status').getByText(/Memuat/).waitFor();
    // selagi menunggu, navigasi tetap lancar
    await page.getByTestId('nav-roadmap').click();
    await waitS(page, 5);
    await page.locator('#projects .card__title', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    assert.equal(await page.locator('#projects .badge', { hasText: 'contoh' }).count(), 0);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('mode intip di layar sentuh: seret satu jari memutar adegan tanpa menggulir halaman', async () => {
  const { ctx, page } = await openPage(browser, server.url, { width: 390, height: 844, mobile: true, motion: 'off' });
  try {
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await page.getByTestId('peek').tap();
    await page.getByTestId('peek-exit').waitFor({ state: 'visible' });
    await page.waitForTimeout(1200);
    const base = await page.screenshot();
    const y0 = await page.evaluate(() => window.scrollY);
    await touch('touchStart', 120, 300);
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', 120 + i * 18, 300 - i * 4);
    }
    await touch('touchEnd');
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.scrollY), y0, 'halaman tidak ikut tergulir');
    const moved = await meanDiff(page, base, await page.screenshot());
    assert.ok(moved > 1, `adegan berputar oleh seretan jari (selisih ${moved.toFixed(2)})`);
    await page.getByTestId('peek-exit').tap();
    assert.equal(await attr(page, 'data-peek'), 'off');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});
