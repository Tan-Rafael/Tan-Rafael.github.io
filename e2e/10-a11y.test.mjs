import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startPreview, launch, openPage, waitS, IDS, lumaStats, cssLuminance, worstContrast } from './helpers.mjs';

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
/** WCAG 2.0, 2.1 dan 2.2 tingkat A dan AA, ditambah praktik terbaik axe (landmark, urutan judul, dst.). */
const RULE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

let server, browser;
before(async () => {
  server = await startPreview();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
});

/** Menjalankan axe pada dokumen yang sedang tampil. Hanya pelanggaran pasti yang dikembalikan. */
async function scan(page) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: AXE });
  return page.evaluate(async (tags) => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({
      rule: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 5).map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 150), why: (n.any[0] ?? n.all[0] ?? n.none[0])?.message ?? '' })),
    }));
  }, RULE_TAGS);
}
const report = (label, v) => `${label}: ${v.length} pelanggaran aksesibilitas\n${JSON.stringify(v, null, 2)}`;

/**
 * Menunggu kata-kata seksi yang aktif selesai memudar masuk dan transisi CSS berhenti. Pemeriksaan kontras harus
 * membaca keadaan akhir; kata yang masih separuh transparan memang sementara dan bukan pelanggaran.
 */
async function settle(page, id, timeout = 5000) {
  await page
    .waitForFunction(
      (sec) =>
        document.querySelectorAll(`#${sec} .rw:not(.on)`).length === 0 &&
        document.getAnimations().every((a) => !(a instanceof CSSTransition) || a.playState !== 'running'),
      id,
      { timeout },
    )
    .catch(() => {});
  await page.waitForTimeout(150);
}

/** Berpindah ke seksi lewat navigasi (desktop) atau gulir langsung (ponsel, titik navigasi disembunyikan). */
async function visit(page, id, k, { phone = false } = {}) {
  if (phone) await page.evaluate((x) => document.getElementById(x)?.scrollIntoView({ behavior: 'instant', block: 'center' }), id);
  else await page.getByTestId('nav-' + id).click();
  await waitS(page, k, 0.12);
  await settle(page, id);
}

async function scanAllSections(page, label, opts) {
  const found = [];
  for (const [k, id] of IDS.entries()) {
    await visit(page, id, k, opts);
    const v = await scan(page);
    if (v.length) found.push({ section: id, violations: v });
  }
  assert.deepEqual(found, [], report(label, found));
}

/* ---------------------------------------------------------------- axe */

for (const theme of ['dark', 'light']) {
  test(`axe: tiap seksi bebas pelanggaran WCAG 2.2 AA (tema ${theme}, bahasa Indonesia)`, async () => {
    const { ctx, page } = await openPage(browser, server.url, { theme });
    try {
      await scanAllSections(page, `tema ${theme}`);
      assert.deepEqual(page.problems, []);
    } finally {
      await ctx.close();
    }
  });
}

test('axe: bahasa Inggris dengan gerak dikurangi (keadaan statis) bebas pelanggaran', async () => {
  const { ctx, page } = await openPage(browser, server.url, { lang: 'en', reduced: true });
  try {
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
    await scanAllSections(page, 'English, reduced motion');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('axe: konsol, dialog proyek, popover pengaturan, dan tab Arcade bebas pelanggaran', async () => {
  const { ctx, page } = await openPage(browser, server.url, { motion: 'off' });
  try {
    const found = [];
    const check = async (label) => {
      const v = await scan(page);
      if (v.length) found.push({ state: label, violations: v });
    };
    // konsol perintah
    await page.keyboard.press('Control+k');
    await page.getByTestId('console').waitFor({ state: 'visible' });
    await check('konsol terbuka');
    await page.getByTestId('console-input').fill('zzz-tidak-ada');
    await check('konsol tanpa hasil');
    await page.keyboard.press('Escape');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    // popover pengaturan
    await page.getByTestId('open-settings').click();
    await check('popover pengaturan');
    await page.keyboard.press('Escape');
    // dialog proyek
    await visit(page, 'projects', 3);
    await page.locator('#projects .card', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    await page.locator('#projects .card', { hasText: 'neuro-notes' }).click();
    await page.getByTestId('project-dialog').waitFor({ state: 'visible' });
    await check('dialog proyek');
    await page.keyboard.press('Escape');
    await page.getByTestId('project-dialog').waitFor({ state: 'hidden' });
    // Arcade: kedua tab
    await visit(page, 'arcade', 6);
    await page.getByTestId('tab-python').click();
    await page.getByTestId('py-run').waitFor({ state: 'visible' });
    await check('tab Python');
    await page.getByTestId('tab-snake').click();
    await page.getByTestId('snake-canvas').waitFor({ state: 'visible' });
    await check('tab Snake');
    assert.deepEqual(found, [], report('keadaan interaktif', found));
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('axe: keadaan galat GitHub (batas permintaan) dan akun kosong bebas pelanggaran', async () => {
  for (const mode of ['ratelimit', 'empty']) {
    const { ctx, page } = await openPage(browser, server.url, { github: mode, motion: 'off' });
    try {
      await visit(page, 'github', 4);
      await page.locator('#github .status').waitFor({ state: 'visible' });
      await page.waitForFunction(() => !/Memuat/.test(document.querySelector('#github .status')?.textContent ?? ''), null, { timeout: 20000 });
      const v = await scan(page);
      assert.deepEqual(v, [], report(`GitHub ${mode}`, v));
    } finally {
      await ctx.close();
    }
  }
});

test('axe: tata letak ponsel (390 px) bebas pelanggaran, juga dengan popover terbuka', async () => {
  for (const theme of ['dark', 'light']) {
    const { ctx, page } = await openPage(browser, server.url, { width: 390, height: 844, mobile: true, theme });
    try {
      await scanAllSections(page, `ponsel ${theme}`, { phone: true });
      await page.getByTestId('open-settings').tap();
      const v = await scan(page);
      assert.deepEqual(v, [], report(`ponsel ${theme}, popover`, v));
      assert.deepEqual(page.problems, []);
    } finally {
      await ctx.close();
    }
  }
});

/* ------------------------------------------------------------ struktur */

test('struktur: satu h1, satu main, tiap seksi berjudul, dan judul beranimasi tetap terbaca utuh oleh pembaca layar', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    const s = await page.evaluate(() => ({
      h1: [...document.querySelectorAll('h1')].filter((h) => h.getClientRects().length > 0).length,
      hiddenExposed: [...document.querySelectorAll('h1')].filter((h) => h.getClientRects().length === 0 && !h.closest('[aria-hidden="true"]')).length,
      main: document.querySelectorAll('main').length,
      sections: [...document.querySelectorAll('main section')].map((el) => {
        const t = document.getElementById(el.getAttribute('aria-labelledby') ?? '');
        return { id: el.id, title: t?.textContent?.trim() ?? null, tag: t?.tagName ?? null };
      }),
      // efek tulis-ulang mengubah teks yang terlihat; nama aksesibelnya harus selalu teks akhir
      scrambled: [...document.querySelectorAll('[data-scramble]')].map((el) => ({ id: el.id, label: el.getAttribute('aria-label'), text: el.dataset.text, visibleHidden: [...el.children].every((c) => c.getAttribute('aria-hidden') === 'true') })),
      landmarks: [...document.querySelectorAll('main, nav[aria-label], aside[aria-label]')].map((el) => el.tagName.toLowerCase()),
      lang: document.documentElement.lang,
    }));
    assert.equal(s.h1, 1, 'tepat satu h1 yang tampil');
    assert.equal(s.hiddenExposed, 0, 'h1 yang tidak tampil (judul CV) juga disembunyikan dari pembaca layar (aria-hidden)');
    assert.equal(s.main, 1, 'tepat satu landmark main');
    assert.deepEqual(s.sections.map((x) => x.id), IDS, 'sembilan seksi berurutan');
    for (const sec of s.sections) assert.ok(sec.title && sec.tag, `seksi ${sec.id} punya judul yang dirujuk aria-labelledby`);
    assert.ok(s.scrambled.length >= 9, 'judul beranimasi ditemukan');
    for (const h of s.scrambled) {
      assert.ok(h.text && h.label === h.text, `judul ${h.id}: aria-label sama dengan teks akhir`);
      assert.equal(h.visibleHidden, true, `judul ${h.id}: lapisan visual disembunyikan dari pembaca layar`);
    }
    assert.deepEqual([...new Set(s.landmarks)].sort(), ['aside', 'main', 'nav']);
    assert.equal(s.lang, 'id');
    // nama aksesibel h1 yang dihitung browser sama dengan teks akhir
    const h1Name = await page.getByRole('heading', { level: 1 }).first().evaluate((el) => el.getAttribute('aria-label'));
    assert.match(h1Name, /Chen Cai Lian/);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('struktur: titik navigasi mengumumkan seksi aktif lewat aria-current', async () => {
  const { ctx, page } = await openPage(browser, server.url, { motion: 'off' });
  try {
    const current = () => page.locator('nav a[aria-current="location"]').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    assert.deepEqual(await current(), ['#hero']);
    await visit(page, 'roadmap', 5);
    assert.deepEqual(await current(), ['#roadmap']);
    await visit(page, 'contact', 8);
    assert.deepEqual(await current(), ['#contact']);
  } finally {
    await ctx.close();
  }
});

/* ------------------------------------------------------------ keyboard */

/**
 * Menelusuri seluruh urutan Tab dan mencatat tiap perhentian: terlihat, punya indikator fokus, berada di
 * layar, dan tidak tertutup elemen tetap (WCAG 2.4.7 dan 2.4.11). Berhenti saat urutan berulang.
 */
async function tabThrough(page, max = 200) {
  const stops = [];
  const seen = new Set();
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    window.scrollTo(0, 0);
  });
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    let y = -1;
    for (let t = 0; t < 12; t++) {
      // tunggu gulir akibat fokus selesai
      const now = await page.evaluate(() => Math.round(window.scrollY));
      if (now === y) break;
      y = now;
      await page.waitForTimeout(40);
    }
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return { body: true };
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const outlined = (n) => {
        const c = getComputedStyle(n);
        return c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 1 && !/rgba\(0, 0, 0, 0\)|transparent/.test(c.outlineColor);
      };
      // Indikator bisa berada pada elemen itu sendiri, atau pada pembungkus :focus-within (kolom formulir
      // menyembunyikan outline bawaan input dan menampilkannya pada pembungkus .field).
      let indicator = outlined(el) || cs.boxShadow !== 'none';
      for (let a = el.parentElement, d = 0; !indicator && a && d < 2; a = a.parentElement, d++) {
        if (a.matches(':focus-within')) indicator = outlined(a);
      }
      const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
      const cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
      const top = document.elementFromPoint(cx, cy);
      const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 34);
      const section = el.closest('section')?.id ?? (el.closest('.controls') ? 'controls' : el.closest('nav') ? 'nav' : el.closest('dialog') ? 'dialog' : '-');
      const order = [...document.querySelectorAll('a[href], button, input, select, textarea, canvas, summary, [tabindex]')].indexOf(el);
      return {
        key: `${order}|${el.tagName}|${el.id}|${name}`,
        tag: el.tagName.toLowerCase(),
        name,
        section,
        visible: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01,
        indicator,
        inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
        obscured: !(top === el || el.contains(top) || (top?.contains(el) ?? false)),
        coveredBy: top ? `${top.tagName.toLowerCase()}.${String(top.className).split(' ')[0]}` : 'tidak ada',
      };
    });
    if (info.body) {
      if (stops.length > 5) break; // kembali ke luar dokumen: satu putaran penuh
      continue;
    }
    if (seen.has(info.key)) break;
    seen.add(info.key);
    stops.push(info);
  }
  return stops;
}

const describeStops = (bad) => bad.map((s) => `${s.section}/${s.tag} "${s.name}"${s.obscured ? ` ditutup ${s.coveredBy}` : ''}`).join('\n');

for (const [name, vp] of [
  ['desktop 1440x900', { width: 1440, height: 900 }],
  ['ponsel 390x844', { width: 390, height: 844, mobile: true }],
]) {
  test(`keyboard (${name}): urutan Tab menjangkau semua bagian, tanpa jebakan, fokus terlihat dan tidak tertutup`, async () => {
    const { ctx, page } = await openPage(browser, server.url, { ...vp, motion: 'off' });
    try {
      await page.locator('#projects .card', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
      const stops = await tabThrough(page);
      assert.ok(stops.length >= 30, `urutan Tab cukup panjang (${stops.length} perhentian)`);
      assert.equal(stops[0].tag, 'a', 'perhentian pertama adalah tautan lewati');
      // semua kelompok fungsi dapat dijangkau dengan keyboard
      const sections = new Set(stops.map((s) => s.section));
      for (const must of ['controls', 'projects', 'arcade', 'contact']) assert.ok(sections.has(must), `bagian ${must} dapat dijangkau dengan Tab`);
      if (!vp.mobile) assert.ok(sections.has('nav'), 'titik navigasi dapat dijangkau dengan Tab');
      const invisible = stops.filter((s) => !s.visible);
      const noIndicator = stops.filter((s) => !s.indicator);
      const offscreen = stops.filter((s) => !s.inView);
      const obscured = stops.filter((s) => s.obscured);
      assert.deepEqual(invisible.map((s) => s.name), [], `fokus mendarat di elemen tak terlihat:\n${describeStops(invisible)}`);
      assert.deepEqual(noIndicator.map((s) => s.name), [], `tanpa indikator fokus:\n${describeStops(noIndicator)}`);
      assert.deepEqual(offscreen.map((s) => s.name), [], `fokus di luar layar:\n${describeStops(offscreen)}`);
      assert.deepEqual(obscured.map((s) => s.name), [], `fokus tertutup elemen lain (WCAG 2.4.11):\n${describeStops(obscured)}`);
      assert.deepEqual(page.problems, []);
    } finally {
      await ctx.close();
    }
  });
}

test('keyboard: tautan lewati memindahkan fokus ke konten utama tanpa merusak halaman', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await page.keyboard.press('Tab');
    const skip = await page.evaluate(() => {
      const el = document.activeElement;
      const r = el.getBoundingClientRect();
      return { cls: el.className, text: el.textContent.trim(), top: r.top, left: r.left, bottom: r.bottom, right: r.right };
    });
    assert.equal(skip.cls, 'skip');
    assert.match(skip.text, /Lompat ke konten/);
    assert.ok(skip.top >= 0 && skip.left >= 0 && skip.bottom <= 900 && skip.right <= 1440, 'tautan lewati terlihat penuh saat difokus');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'content', 'fokus pindah ke <main>');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => !!document.activeElement?.closest('main, nav, aside')), true, 'Tab berikutnya tetap di dalam halaman');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.scene), 'ready');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('keyboard: konsol perintah memerangkap fokus selama terbuka dan mengembalikannya ke pemicu', async () => {
  const { ctx, page } = await openPage(browser, server.url, { motion: 'off' });
  try {
    // Dialog modal membuat halaman di belakangnya inert. Tab dari elemen terakhir sah keluar ke UI browser
    // (document.body), tetapi tidak boleh pernah jatuh ke elemen halaman.
    const where = () =>
      page.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body || a === document.documentElement) return 'browser';
        return a.closest('dialog[open]') ? 'dialog' : 'halaman';
      });
    for (const trigger of ['nav-about', 'open-console']) {
      const el = page.getByTestId(trigger);
      await el.focus();
      if (trigger === 'open-console') await page.keyboard.press('Enter');
      else await page.keyboard.press('Control+k');
      await page.getByTestId('console').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')), 'console-input', `fokus awal di kolom perintah (${trigger})`);
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Tab');
        assert.notEqual(await where(), 'halaman', `Tab ke-${i + 1} tidak lari ke halaman di balik dialog`);
      }
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Shift+Tab');
        assert.notEqual(await where(), 'halaman', `Shift+Tab ke-${i + 1} tidak lari ke halaman di balik dialog`);
      }
      // setelah berputar, fokus kembali bisa dipulihkan ke kolom perintah tanpa menyentuh halaman
      await page.getByTestId('console-input').focus();
      assert.equal(await where(), 'dialog');
      await page.keyboard.press('Escape');
      await page.getByTestId('console').waitFor({ state: 'hidden' });
      assert.equal(await el.evaluate((n) => n === document.activeElement), true, `fokus kembali ke pemicu (${trigger})`);
    }
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('keyboard: popover pengaturan ditutup dengan Esc dan fokus kembali ke tombolnya', async () => {
  const { ctx, page } = await openPage(browser, server.url, { motion: 'off' });
  try {
    const btn = page.getByTestId('open-settings');
    await btn.focus();
    await page.keyboard.press('Enter');
    assert.equal(await btn.getAttribute('aria-expanded'), 'true');
    await page.getByTestId('motion-switch').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('motion-switch').waitFor({ state: 'hidden' });
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    assert.equal(await btn.evaluate((n) => n === document.activeElement), true, 'fokus kembali ke tombol pengaturan');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('keyboard: fungsi utama dapat dioperasikan tanpa mouse (pencarian, kartu, tab Arcade, Snake)', async () => {
  const { ctx, page } = await openPage(browser, server.url, { motion: 'off' });
  try {
    await page.locator('#projects .card', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    // pencarian proyek dengan keyboard
    const search = page.locator('#project-search');
    await search.focus();
    await page.keyboard.type('snake');
    assert.deepEqual(await page.locator('#projects .card__title').allTextContents(), ['snake-lab']);
    await search.fill('');
    // kartu: Enter membuka rincian, Esc menutup, fokus kembali ke kartu
    const card = page.locator('#projects .card', { hasText: 'neuro-notes' });
    await card.focus();
    await page.keyboard.press('Enter');
    await page.getByTestId('project-dialog').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('project-dialog').waitFor({ state: 'hidden' });
    assert.equal(await card.evaluate((n) => n === document.activeElement), true, 'fokus kembali ke kartu');
    // tab Arcade mengikuti pola APG: satu perhentian Tab, panah kiri/kanan, Home dan End
    await visit(page, 'arcade', 6);
    const snakeTab = page.getByTestId('tab-snake');
    const pyTab = page.getByTestId('tab-python');
    await snakeTab.focus();
    assert.equal(await snakeTab.getAttribute('tabindex'), '0');
    assert.equal(await pyTab.getAttribute('tabindex'), '-1', 'hanya tab terpilih yang ada di urutan Tab');
    await page.keyboard.press('ArrowRight');
    assert.equal(await pyTab.getAttribute('aria-selected'), 'true');
    assert.equal(await pyTab.evaluate((n) => n === document.activeElement), true, 'fokus ikut berpindah ke tab Python');
    assert.equal(await page.getByTestId('py-run').isVisible(), true);
    await page.keyboard.press('Home');
    assert.equal(await snakeTab.getAttribute('aria-selected'), 'true');
    await page.keyboard.press('End');
    assert.equal(await pyTab.getAttribute('aria-selected'), 'true');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await snakeTab.getAttribute('aria-selected'), 'true');
    // Snake dimulai dari tombol dengan keyboard
    const primary = page.getByTestId('snake-primary');
    await primary.focus();
    assert.equal((await primary.textContent()).trim(), 'Mulai');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-testid=snake-primary]')?.textContent?.trim() === 'Jeda', null, { timeout: 5000 });
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

/* ----------------------------------------------------- kontras terukur */

test('kontras terukur: teks HUD di atas adegan 3D memenuhi 4,5:1 di semua seksi, kedua tema', async () => {
  for (const theme of ['dark', 'light']) {
    const { ctx, page } = await openPage(browser, server.url, { theme });
    try {
      const rows = [];
      for (const [k, id] of IDS.entries()) {
        await visit(page, id, k);
        const info = await page.evaluate(() => {
          const el = document.querySelector('.readout');
          const r = el.getBoundingClientRect();
          const b = el.querySelector('b');
          return { x: r.x, y: r.y, w: r.width, h: r.height, color: getComputedStyle(el).color, bcolor: b ? getComputedStyle(b).color : null };
        });
        // sembunyikan teks agar yang terpotret hanya latar (adegan 3D) di belakangnya
        await page.evaluate(() => (document.querySelector('.readout').style.visibility = 'hidden'));
        await page.waitForTimeout(120);
        const pad = 6;
        const buf = await page.screenshot({ clip: { x: Math.max(0, info.x - pad), y: Math.max(0, info.y - pad), width: info.w + pad * 2, height: info.h + pad * 2 } });
        await page.evaluate(() => (document.querySelector('.readout').style.visibility = ''));
        const st = await lumaStats(page, buf);
        rows.push({ id, text: worstContrast(cssLuminance(info.color), st), amber: info.bcolor ? worstContrast(cssLuminance(info.bcolor), st) : null });
      }
      for (const r of rows) {
        assert.ok(r.text >= 4.5, `tema ${theme}, ${r.id}: teks HUD ${r.text.toFixed(2)}:1`);
        if (r.amber !== null) assert.ok(r.amber >= 4.5, `tema ${theme}, ${r.id}: nama seksi pada HUD ${r.amber.toFixed(2)}:1`);
      }
    } finally {
      await ctx.close();
    }
  }
});
