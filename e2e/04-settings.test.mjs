import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startPreview, launch, openPage, waitScene, bg, meanDiff } from './helpers.mjs';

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
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('c3d:settings') ?? 'null'));
const openSettings = async (page) => {
  const btn = page.getByTestId('open-settings');
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
  await page.getByRole('group', { name: 'Pengaturan' }).waitFor({ state: 'visible' });
};
const reload = async (page) => {
  await page.reload({ waitUntil: 'load' });
  await waitScene(page);
};

test('bahasa: tombol ID/EN mengganti seluruh halaman dan tersimpan setelah muat ulang', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    assert.equal(await page.getByTestId('lang-id').getAttribute('aria-pressed'), 'true');
    await page.getByTestId('lang-en').click();
    assert.equal(await attr(page, 'lang'), 'en');
    assert.equal(await page.getByTestId('lang-en').getAttribute('aria-pressed'), 'true');
    assert.equal((await page.getByTestId('nav-projects').textContent()).trim(), 'Projects');
    await page.getByRole('heading', { level: 2, name: 'Projects' }).waitFor({ state: 'attached' });
    assert.equal((await stored(page)).lang, 'en');
    await reload(page);
    assert.equal(await attr(page, 'lang'), 'en');
    assert.equal(await page.getByTestId('lang-en').getAttribute('aria-pressed'), 'true');
    await page.getByTestId('lang-id').click();
    assert.equal((await page.getByTestId('nav-projects').textContent()).trim(), 'Proyek');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('bahasa awal mengikuti browser, dan ?lang= menang atas browser', async () => {
  for (const [locale, query, want] of [
    ['id-ID', '', 'id'],
    ['en-US', '', 'en'],
    ['en-US', '?lang=id', 'id'],
    ['id-ID', '?lang=en', 'en'],
  ]) {
    const { ctx, page } = await openPage(browser, server.url + query, { seed: false, locale, wait: false });
    try {
      await page.waitForFunction(() => document.documentElement.dataset.theme);
      assert.equal(await attr(page, 'lang'), want, `${locale}${query}`);
    } finally {
      await ctx.close();
    }
  }
});

test('tema: siklus tiga keadaan, label tombol ikut, latar berubah, tersimpan, dan mengikuti sistem saat otomatis', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    const cycle = page.getByTestId('theme-cycle');
    assert.equal(await attr(page, 'data-theme'), 'dark');
    const dark = await bg(page);
    await cycle.click();
    assert.equal(await attr(page, 'data-theme'), 'light');
    assert.match(await cycle.getAttribute('aria-label'), /Terang/);
    const light = await bg(page);
    assert.notEqual(light, dark);
    assert.equal((await stored(page)).theme, 'light');
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'light');
    await cycle.click(); // otomatis
    assert.match(await cycle.getAttribute('aria-label'), /Otomatis/);
    assert.equal((await stored(page)).theme, 'auto');
    assert.equal(await attr(page, 'data-theme'), 'dark', 'sistem gelap');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    assert.equal(await bg(page), light);
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await cycle.click(); // gelap
    assert.match(await cycle.getAttribute('aria-label'), /Gelap/);
    assert.equal(await bg(page), dark);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('popover pengaturan: aria-expanded, Esc menutup dan mengembalikan fokus, klik di luar menutup', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    const btn = page.getByTestId('open-settings');
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    await btn.click();
    assert.equal(await btn.getAttribute('aria-expanded'), 'true');
    const pop = page.getByRole('group', { name: 'Pengaturan' });
    await pop.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await pop.waitFor({ state: 'detached' });
    assert.equal(await btn.evaluate((el) => el === document.activeElement), true);
    assert.equal(await btn.getAttribute('aria-expanded'), 'false');
    await btn.click();
    await pop.waitFor({ state: 'visible' });
    await page.mouse.click(40, 450);
    await pop.waitFor({ state: 'detached' });
  } finally {
    await ctx.close();
  }
});

test('gerak: saklar mematikan gerak, slider dan ayunan ikut nonaktif, pilihan tersimpan', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await openSettings(page);
    const motion = page.getByRole('switch', { name: 'Gerak' });
    const sway = page.getByRole('switch', { name: 'Ayunan kamera halus' });
    const intensity = page.getByTestId('intensity');
    assert.equal(await motion.getAttribute('aria-checked'), 'true');
    assert.equal(await attr(page, 'data-motion'), 'on');
    assert.equal(await intensity.isDisabled(), false);
    await motion.click();
    assert.equal(await motion.getAttribute('aria-checked'), 'false');
    assert.equal(await attr(page, 'data-motion'), 'off');
    assert.equal(await intensity.isDisabled(), true);
    assert.equal(await sway.isDisabled(), true);
    assert.equal((await stored(page)).motion, 'off');
    await motion.click();
    assert.equal(await attr(page, 'data-motion'), 'on');
    assert.equal(await intensity.isDisabled(), false);
    assert.equal((await stored(page)).motion, 'on');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('intensitas, ayunan dan kualitas tersimpan lalu dipulihkan setelah muat ulang', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await openSettings(page);
    await page.getByTestId('intensity').fill('30');
    await page.getByTestId('quality').selectOption('low');
    await page.getByRole('switch', { name: 'Ayunan kamera halus' }).click();
    const s = await stored(page);
    assert.equal(s.intensity, 0.3);
    assert.equal(s.quality, 'low');
    assert.equal(s.sway, true);
    await reload(page);
    await openSettings(page);
    assert.equal(await page.getByTestId('intensity').inputValue(), '30');
    assert.equal(await page.getByTestId('quality').inputValue(), 'low');
    assert.equal(await page.getByRole('switch', { name: 'Ayunan kamera halus' }).getAttribute('aria-checked'), 'true');
    // catatan renderer memakai tingkat kualitas yang berlaku
    await page.getByRole('group', { name: 'Pengaturan' }).getByText(/Renderer: kualitas low/).waitFor();
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('gerak sistem dikurangi: mulai mati dengan catatan, pilihan eksplisit pengguna menang', async () => {
  const { ctx, page } = await openPage(browser, server.url, { reduced: true });
  try {
    assert.equal(await attr(page, 'data-motion'), 'off');
    await openSettings(page);
    const pop = page.getByRole('group', { name: 'Pengaturan' });
    await pop.getByText(/meminta gerak dikurangi/).waitFor();
    const motion = page.getByRole('switch', { name: 'Gerak' });
    assert.equal(await motion.getAttribute('aria-checked'), 'false');
    await motion.click();
    assert.equal(await attr(page, 'data-motion'), 'on');
    assert.equal(await pop.getByText(/meminta gerak dikurangi/).count(), 0, 'catatan hilang setelah pilihan eksplisit');
    assert.equal((await stored(page)).motion, 'on');
  } finally {
    await ctx.close();
  }
});

test('mode intip: tombol, aria-pressed, konten tersembunyi, keluar lewat tombol atau Esc', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    const peek = page.getByTestId('peek');
    const mainVisibility = () => page.evaluate(() => getComputedStyle(document.querySelector('main')).visibility);
    assert.equal(await peek.getAttribute('aria-pressed'), 'false');
    assert.equal(await mainVisibility(), 'visible');
    await peek.click();
    assert.equal(await attr(page, 'data-peek'), 'on');
    assert.equal(await peek.getAttribute('aria-pressed'), 'true');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('main')).visibility === 'hidden');
    await page.getByTestId('peek-exit').waitFor({ state: 'visible' });
    await page.getByTestId('peek-exit').click();
    assert.equal(await attr(page, 'data-peek'), 'off');
    assert.equal(await mainVisibility(), 'visible');
    await peek.click();
    await page.getByTestId('peek-exit').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.documentElement.dataset.peek === 'off');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('mode intip: menyeret adegan memutar kamera dan Reset kamera mengembalikannya', async () => {
  const { ctx, page } = await openPage(browser, server.url, { motion: 'off' });
  try {
    await page.getByTestId('peek').click();
    await page.getByTestId('peek-exit').waitFor({ state: 'visible' });
    await page.waitForTimeout(1200);
    const base = await page.screenshot();
    await page.waitForTimeout(400);
    const still = await page.screenshot();
    const noise = await meanDiff(page, base, still);
    assert.ok(noise < 0.5, `adegan diam harus stabil (selisih ${noise.toFixed(3)})`);
    await page.mouse.move(720, 450);
    await page.mouse.down();
    await page.mouse.move(980, 400, { steps: 14 });
    await page.mouse.up();
    await page.waitForTimeout(1500);
    const dragged = await meanDiff(page, base, await page.screenshot());
    assert.ok(dragged > noise + 1, `seretan harus mengubah tampilan (selisih ${dragged.toFixed(2)}, derau ${noise.toFixed(3)})`);
    await openSettings(page);
    await page.getByRole('group', { name: 'Pengaturan' }).getByRole('button', { name: 'Reset kamera' }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('group', { name: 'Pengaturan' }).waitFor({ state: 'detached' });
    // Esc yang menutup popover tidak boleh sekaligus keluar dari mode intip
    assert.equal(await attr(page, 'data-peek'), 'on');
    await page.waitForTimeout(2200);
    const restored = await meanDiff(page, base, await page.screenshot());
    assert.ok(restored < dragged / 2, `reset harus mendekati tampilan awal (setelah reset ${restored.toFixed(2)}, setelah seret ${dragged.toFixed(2)})`);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('pengaturan rusak di penyimpanan dipulihkan ke bawaan tanpa error', async () => {
  const bad = ['{"lang":"xx","theme":5,"intensity":9,"quality":"ultra","motion":null}', '{bukan json', '[]', '"teks"'];
  for (const raw of bad) {
    const { ctx, page } = await openPage(browser, server.url, { seed: false, locale: 'en-US', storage: { 'c3d:settings': raw } });
    try {
      assert.equal(await attr(page, 'lang'), 'en', raw);
      assert.equal(await attr(page, 'data-theme'), 'dark', raw);
      await page.getByTestId('open-settings').click();
      await page.getByTestId('intensity').waitFor({ state: 'visible' });
      const v = await page.getByTestId('intensity').inputValue();
      assert.ok(['70', '100'].includes(v), `intensitas dalam batas (${v}) untuk ${raw}`);
      assert.equal(await page.getByTestId('quality').inputValue(), 'auto', raw);
      assert.deepEqual(page.problems, [], raw);
    } finally {
      await ctx.close();
    }
  }
});

test('penyimpanan tidak tersedia: halaman tetap jalan dan pengaturan berlaku di memori', async () => {
  const { ctx, page } = await openPage(browser, server.url, {
    seed: false,
    locale: 'en-US',
    extraInit: () => {
      const deny = () => {
        throw new DOMException('denied', 'SecurityError');
      };
      Object.defineProperty(window, 'localStorage', { configurable: true, get: deny });
      Object.defineProperty(window, 'sessionStorage', { configurable: true, get: deny });
    },
  });
  try {
    assert.equal(await attr(page, 'lang'), 'en');
    await page.getByTestId('lang-id').click();
    assert.equal(await attr(page, 'lang'), 'id');
    await page.getByTestId('theme-cycle').click();
    assert.equal(await attr(page, 'data-theme'), 'dark');
    await page.getByTestId('theme-cycle').click();
    assert.equal(await attr(page, 'data-theme'), 'light');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});
