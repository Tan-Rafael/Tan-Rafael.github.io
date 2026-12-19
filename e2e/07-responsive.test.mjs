import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startPreview, launch, openPage, scrollToSection, hOverflow, IDS } from './helpers.mjs';

let server, browser;
before(async () => {
  server = await startPreview();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
});

const VIEWPORTS = [
  { name: 'ponsel kecil 320x568', width: 320, height: 568, mobile: true },
  { name: 'ponsel 390x844', width: 390, height: 844, mobile: true },
  { name: 'ponsel lanskap 844x390', width: 844, height: 390, mobile: true },
  { name: 'tablet 820x1180', width: 820, height: 1180, mobile: true },
  { name: 'laptop kecil 1024x700', width: 1024, height: 700, mobile: false },
  { name: 'desktop 1920x1080', width: 1920, height: 1080, mobile: false },
];

/** Dijalankan di halaman: kumpulkan pelanggaran tata letak pada keadaan layar saat ini. */
function audit() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const bad = [];
  const label = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}${el.getAttribute('data-testid') ? '[' + el.getAttribute('data-testid') + ']' : ''}`;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false;
    return true;
  };
  if (document.documentElement.scrollWidth > vw) bad.push(`scroll horizontal: ${document.documentElement.scrollWidth} > ${vw}`);
  // Bilah kontrol harus utuh di dalam layar
  const controls = document.querySelector('.controls');
  if (controls) {
    const r = controls.getBoundingClientRect();
    if (r.left < -0.5 || r.right > vw + 0.5 || r.top < -0.5 || r.bottom > vh + 0.5) bad.push(`bilah kontrol keluar layar: ${Math.round(r.left)}..${Math.round(r.right)} dari ${vw}`);
    // tombol di dalamnya tidak boleh saling menimpa
    const kids = [...controls.querySelectorAll('button')].filter(visible).map((b) => ({ b, r: b.getBoundingClientRect() }));
    for (let i = 0; i < kids.length; i++)
      for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].r;
        const c = kids[j].r;
        const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left);
        const oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
        if (ox > 1 && oy > 1) bad.push(`tombol kontrol saling menimpa: ${label(kids[i].b)} dan ${label(kids[j].b)}`);
      }
  }
  // Target sentuh minimal 24x24 CSS px (WCAG 2.2, 2.5.8) untuk kontrol mandiri yang terlihat
  for (const el of document.querySelectorAll('button, select, input:not([type=hidden]), textarea, [role=tab], [role=switch], .dots__a')) {
    if (!visible(el)) continue;
    if (el.closest('dialog:not([open])')) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue; // di luar layar saat ini
    if (r.width < 24 - 0.5 || r.height < 24 - 0.5) bad.push(`target sentuh kecil ${Math.round(r.width)}x${Math.round(r.height)}: ${label(el)}`);
  }
  // Panel konten tidak boleh keluar dari lebar layar dan teksnya tidak boleh meluap
  for (const p of document.querySelectorAll('.panel')) {
    if (!visible(p)) continue;
    const r = p.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) continue;
    if (r.left < -0.5 || r.right > vw + 0.5) bad.push(`panel keluar layar: ${Math.round(r.left)}..${Math.round(r.right)} dari ${vw} (${label(p)})`);
    for (const el of p.querySelectorAll('*')) {
      if (el.closest('pre, textarea, .heat, .cv')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'inline') continue;
      if (el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'visible') {
        const er = el.getBoundingClientRect();
        if (er.bottom < 0 || er.top > vh) continue;
        bad.push(`isi meluap ${el.scrollWidth}>${el.clientWidth}: ${label(el)}`);
      }
    }
  }
  return bad;
}

for (const vp of VIEWPORTS) {
  test(`tata letak ${vp.name}: tanpa scroll horizontal, kontrol utuh, target sentuh cukup, di sembilan seksi`, async () => {
    const { ctx, page } = await openPage(browser, server.url, { width: vp.width, height: vp.height, mobile: vp.mobile, motion: 'off' });
    try {
      const report = [];
      for (const id of IDS) {
        await scrollToSection(page, id);
        const bad = await page.evaluate(audit);
        for (const b of bad) report.push(`[${id}] ${b}`);
        assert.equal(await hOverflow(page), 0, `overflow horizontal di ${id}`);
      }
      assert.deepEqual([...new Set(report)], []);
      assert.deepEqual(page.problems, []);
    } finally {
      await ctx.close();
    }
  });
}

test('ponsel: adegan 3D di atas dan panel di bawah, titik navigasi tersembunyi, tombol cetak disembunyikan', async () => {
  const { ctx, page } = await openPage(browser, server.url, { width: 390, height: 844, mobile: true });
  try {
    assert.equal(await page.locator('.dots').isVisible(), false);
    assert.equal(await page.locator('.controls').getByRole('button', { name: 'Cetak CV' }).isVisible(), false, 'tombol cetak di bilah kontrol disembunyikan di ponsel');
    await scrollToSection(page, 'about');
    const panel = await page.locator('#about .panel').boundingBox();
    const view = page.viewportSize();
    assert.ok(panel.y > view.height * 0.3, `panel di bawah area adegan (y=${Math.round(panel.y)})`);
    assert.ok(panel.x >= 0 && panel.x + panel.width <= view.width);
    // panel dapat dibaca: teks isi minimal 14px
    const fs = await page.locator('#about .panel p').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    assert.ok(fs >= 14, `ukuran teks ${fs}px`);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('ponsel kecil 320px: popover pengaturan, konsol dan dialog proyek muat di layar', async () => {
  const { ctx, page } = await openPage(browser, server.url, { width: 320, height: 568, mobile: true });
  try {
    const fit = async (selector, what) => {
      const r = await page.locator(selector).first().boundingBox();
      assert.ok(r, `${what} tampil`);
      assert.ok(r.x >= -0.5 && r.x + r.width <= 320.5, `${what} dalam lebar layar (${Math.round(r.x)}..${Math.round(r.x + r.width)})`);
      assert.ok(r.y >= -0.5 && r.y + r.height <= 568.5, `${what} dalam tinggi layar (${Math.round(r.y)}..${Math.round(r.y + r.height)})`);
    };
    await page.getByTestId('open-settings').tap();
    await page.getByRole('group', { name: 'Pengaturan' }).waitFor({ state: 'visible' });
    await fit('.pop', 'popover pengaturan');
    await page.keyboard.press('Escape');
    await page.getByTestId('open-console').tap();
    await page.getByTestId('console').waitFor({ state: 'visible' });
    await fit('.console', 'konsol');
    await page.getByTestId('console-input').fill('buka neuro');
    await page.getByTestId('console').getByRole('option').first().tap();
    const dlg = page.getByTestId('project-dialog');
    await dlg.waitFor({ state: 'visible', timeout: 20000 });
    await fit('.pd', 'dialog proyek');
    const close = dlg.getByRole('button', { name: 'Tutup' }).first();
    const cb = await close.boundingBox();
    assert.ok(cb.x >= 0 && cb.x + cb.width <= 320 && cb.y >= 0, 'tombol tutup terjangkau');
    await close.tap();
    await dlg.waitFor({ state: 'hidden' });
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Snake muat di layar ponsel tanpa harus menggulir untuk melihat seluruh papan dan tombol arah', async () => {
  const { ctx, page } = await openPage(browser, server.url, { width: 390, height: 844, mobile: true });
  try {
    await page.evaluate(() => {
      location.hash = '#arcade';
    });
    await scrollToSection(page, 'arcade');
    const canvas = await page.getByTestId('snake-canvas').boundingBox();
    const pad = await page.locator('.dpad').boundingBox();
    const view = page.viewportSize();
    assert.ok(canvas.x >= 0 && canvas.x + canvas.width <= view.width, 'papan dalam lebar layar');
    assert.ok(pad.x >= 0 && pad.x + pad.width <= view.width, 'D-pad dalam lebar layar');
    assert.ok(canvas.height > 150, 'papan cukup besar untuk dimainkan');
    assert.equal(Math.round((canvas.width / canvas.height) * 100) / 100, 1.25, 'rasio papan 20:16 terjaga');
  } finally {
    await ctx.close();
  }
});

test('zoom teks 200%: konten tetap terbaca tanpa scroll horizontal pada 1280px', async () => {
  const { ctx, page } = await openPage(browser, server.url, { width: 640, height: 450, motion: 'off' });
  try {
    // 640 CSS px setara 1280px pada zoom 200% (WCAG 1.4.4 dan 1.4.10)
    for (const id of ['hero', 'projects', 'github', 'contact']) {
      await scrollToSection(page, id);
      assert.equal(await hOverflow(page), 0, `overflow di ${id}`);
    }
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});
