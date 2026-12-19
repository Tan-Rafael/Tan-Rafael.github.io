import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startPreview, launch, openPage, scrollToSection, waitS, hash } from './helpers.mjs';

let server, browser;
before(async () => {
  server = await startPreview();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
});

test('titik navigasi: klik pindah ke seksi, hash dan penanda aktif ikut', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await page.getByTestId('nav-projects').click();
    await waitS(page, 3);
    assert.equal(await hash(page), '#projects');
    assert.equal(await page.getByTestId('nav-projects').getAttribute('aria-current'), 'location');
    assert.equal(await page.getByTestId('nav-hero').getAttribute('aria-current'), null);
    await page.getByRole('heading', { level: 2, name: 'Proyek' }).waitFor({ state: 'visible' });
    await page.getByTestId('nav-contact').click();
    await waitS(page, 8);
    assert.equal(await hash(page), '#contact');
    await page.getByTestId('nav-hero').click();
    await waitS(page, 0);
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('hash mengikuti scroll dan readout menunjukkan dimensi aktif', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await scrollToSection(page, 'about');
    await page.waitForFunction(() => location.hash === '#about');
    assert.match(await page.locator('.readout').innerText(), /02\/09/);
    await scrollToSection(page, 'journey');
    await page.waitForFunction(() => location.hash === '#journey');
    assert.match(await page.locator('.readout').innerText(), /08\/09/);
    const p = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--p')));
    assert.ok(Math.abs(p - 7 / 8) < 0.02, `--p=${p}`);
  } finally {
    await ctx.close();
  }
});

for (const [h, k] of [
  ['#about', 1],
  ['#github', 4],
  ['#contact', 8],
]) {
  test(`tautan dalam ${h} membuka langsung di seksinya`, async () => {
    const { ctx, page } = await openPage(browser, server.url + h);
    try {
      await waitS(page, k);
      assert.equal(await hash(page), h);
      const top = await page.evaluate((id) => document.getElementById(id).getBoundingClientRect().top, h.slice(1));
      assert.ok(top <= 2 && top > -600, `bagian atas seksi ada di layar (top=${top})`);
    } finally {
      await ctx.close();
    }
  });
}

test('tautan dalam #projects/<slug> membuka dialog proyek, Esc menutupnya dan hash kembali', async () => {
  const { ctx, page } = await openPage(browser, server.url + '#projects/neuro-notes');
  try {
    const dlg = page.getByTestId('project-dialog');
    await dlg.waitFor({ state: 'visible', timeout: 20000 });
    assert.equal(await dlg.getByRole('heading', { level: 2 }).innerText(), 'neuro-notes');
    assert.match(await dlg.innerText(), /Python/);
    const link = dlg.getByRole('link', { name: /Buka di GitHub/ });
    assert.equal(await link.getAttribute('href'), 'https://github.com/Tan-Rafael/neuro-notes');
    assert.match((await link.getAttribute('rel')) ?? '', /noopener/);
    assert.equal(await hash(page), '#projects/neuro-notes');
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'hidden' });
    // Event "close" milik <dialog> dikirim sebagai task terpisah, jadi hash kembali sesaat setelah dialog hilang.
    await page.waitForFunction(() => location.hash === '#projects', null, { timeout: 5000 });
    assert.equal(await hash(page), '#projects');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('tautan dalam #arcade/python membuka tab Python', async () => {
  const { ctx, page } = await openPage(browser, server.url + '#arcade/python');
  try {
    await waitS(page, 6);
    assert.equal(await page.getByTestId('tab-python').getAttribute('aria-selected'), 'true');
    assert.equal(await page.getByTestId('tab-snake').getAttribute('aria-selected'), 'false');
  } finally {
    await ctx.close();
  }
});

test('mengubah hash saat berjalan memindahkan halaman (hashchange)', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await page.evaluate(() => {
      location.hash = '#roadmap';
    });
    await waitS(page, 5);
    await page.evaluate(() => {
      location.hash = '#arcade/snake';
    });
    await waitS(page, 6);
    assert.equal(await page.getByTestId('tab-snake').getAttribute('aria-selected'), 'true');
  } finally {
    await ctx.close();
  }
});

test('hash tidak dikenal diabaikan tanpa error', async () => {
  const { ctx, page } = await openPage(browser, server.url + '#tidak-ada/xyz');
  try {
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('tautan lewati-ke-konten: Tab pertama, Enter memindahkan fokus ke konten', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'skip');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'content');
  } finally {
    await ctx.close();
  }
});
