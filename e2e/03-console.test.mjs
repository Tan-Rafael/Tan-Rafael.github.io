import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startPreview, launch, openPage, waitS, hash } from './helpers.mjs';

let server, browser;
before(async () => {
  server = await startPreview();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
});

const html = (page, attr) => page.evaluate((a) => document.documentElement.getAttribute(a), attr);
const list = (page) => page.getByTestId('console').getByRole('option');
const open = async (page) => {
  await page.keyboard.press('Control+k');
  await page.getByTestId('console').waitFor({ state: 'visible' });
};

test('Ctrl+K membuka konsol dan memfokuskan kolom, Ctrl+K lagi menutupnya, fokus kembali', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    const trigger = page.getByTestId('open-console');
    await trigger.focus();
    await open(page);
    const input = page.getByTestId('console-input');
    assert.equal(await input.evaluate((el) => el === document.activeElement), true);
    assert.equal(await input.getAttribute('role'), 'combobox');
    // tanpa ketikan: semua perintah tampil, yang pertama terpilih
    const options = list(page);
    assert.ok((await options.count()) >= 20, 'daftar perintah lengkap');
    assert.equal(await options.first().getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Control+k');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    assert.equal(await trigger.evaluate((el) => el === document.activeElement), true, 'fokus kembali ke pemicu');
    await open(page);
    await page.keyboard.press('Escape');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('tombol konsol di bilah kontrol membuka konsol, klik latar menutupnya', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await page.getByTestId('open-console').click();
    await page.getByTestId('console').waitFor({ state: 'visible' });
    await page.mouse.click(8, 8);
    await page.getByTestId('console').waitFor({ state: 'hidden' });
  } finally {
    await ctx.close();
  }
});

test('mengetik menyaring perintah; panah dan Enter menjalankan: "Pergi ke Roadmap"', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await open(page);
    await page.getByTestId('console-input').fill('roadmap');
    const first = list(page).first();
    assert.match(await first.innerText(), /Pergi ke Roadmap/);
    await page.keyboard.press('Enter');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    await waitS(page, 5);
    assert.equal(await hash(page), '#roadmap');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('panah bawah/atas, PageUp dan PageDown memindahkan pilihan dan aria-activedescendant', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    // Daftar perintah ikut memuat proyek dari GitHub; tunggu datanya masuk agar jumlah item tidak berubah di tengah tes.
    await page.locator('#projects .card', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    await open(page);
    const input = page.getByTestId('console-input');
    assert.equal(await input.getAttribute('aria-activedescendant'), 'cmd-0');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    assert.equal(await input.getAttribute('aria-activedescendant'), 'cmd-2');
    assert.equal(await page.locator('#cmd-2').getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('#cmd-0').getAttribute('aria-selected'), 'false');
    await page.keyboard.press('ArrowUp');
    assert.equal(await input.getAttribute('aria-activedescendant'), 'cmd-1');
    await page.keyboard.press('PageDown');
    const count = await list(page).count();
    assert.equal(await input.getAttribute('aria-activedescendant'), `cmd-${count - 1}`);
    await page.keyboard.press('ArrowDown'); // melingkar
    assert.equal(await input.getAttribute('aria-activedescendant'), 'cmd-0');
    await page.keyboard.press('ArrowUp');
    assert.equal(await input.getAttribute('aria-activedescendant'), `cmd-${count - 1}`);
    await page.keyboard.press('PageUp');
    assert.equal(await input.getAttribute('aria-activedescendant'), 'cmd-0');
    // Memilih dengan panah tidak menggulir halaman di belakang dialog
    assert.equal(await page.evaluate(() => window.scrollY), 0);
  } finally {
    await ctx.close();
  }
});

test('perintah tema: "Tema: Terang" mengganti tema dan menyimpannya', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    assert.equal(await html(page, 'data-theme'), 'dark');
    await open(page);
    await page.getByTestId('console-input').fill('tema terang');
    await page.keyboard.press('Enter');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    assert.equal(await html(page, 'data-theme'), 'light');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('c3d:settings')));
    assert.equal(stored.theme, 'light');
  } finally {
    await ctx.close();
  }
});

test('perintah bahasa: "lang en" mengubah bahasa seluruh halaman', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    assert.equal(await html(page, 'lang'), 'id');
    await open(page);
    await page.getByTestId('console-input').fill('lang en');
    await page.keyboard.press('Enter');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    assert.equal(await html(page, 'lang'), 'en');
    assert.equal(await page.getByTestId('lang-en').getAttribute('aria-pressed'), 'true');
    assert.equal((await page.getByTestId('nav-projects').textContent()).trim(), 'Projects');
    // konsol sendiri ikut berbahasa Inggris
    await open(page);
    assert.match(await page.getByTestId('console-input').getAttribute('placeholder'), /Type a command/);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('perintah gerak dan intip: "motion off" mematikan gerak, "peek" menyembunyikan konten', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await open(page);
    await page.getByTestId('console-input').fill('motion off');
    await page.keyboard.press('Enter');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    assert.equal(await html(page, 'data-motion'), 'off');
    await open(page);
    await page.getByTestId('console-input').fill('intip');
    await page.keyboard.press('Enter');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    assert.equal(await html(page, 'data-peek'), 'on');
    await page.getByTestId('peek-exit').click();
    assert.equal(await html(page, 'data-peek'), 'off');
  } finally {
    await ctx.close();
  }
});

test('perintah arcade: "snake" dan "python" membuka tab yang benar dan menaruh hash', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await open(page);
    await page.getByTestId('console-input').fill('python');
    await page.keyboard.press('Enter');
    await waitS(page, 6);
    assert.equal(await page.getByTestId('tab-python').getAttribute('aria-selected'), 'true');
    await open(page);
    await page.getByTestId('console-input').fill('snake');
    await page.keyboard.press('Enter');
    await waitS(page, 6);
    assert.equal(await page.getByTestId('tab-snake').getAttribute('aria-selected'), 'true');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('perintah buka proyek memakai data repo: "buka neuro" membuka dialog', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    // Daftar perintah proyek dibangun dari data repo: tunggu sampai data tiruan GitHub tampil di kartu.
    await page.locator('#projects').getByText('neuro-notes').first().waitFor({ state: 'attached', timeout: 20000 });
    await open(page);
    await page.getByTestId('console-input').fill('buka neuro');
    await page.keyboard.press('Enter');
    const dlg = page.getByTestId('project-dialog');
    await dlg.waitFor({ state: 'visible', timeout: 20000 });
    assert.equal(await dlg.getByRole('heading', { level: 2 }).innerText(), 'neuro-notes');
    assert.equal(await hash(page), '#projects/neuro-notes');
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'hidden' });
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('perintah proyek yang tidak ada menampilkan pesan, bukan error', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await open(page);
    await page.getByTestId('console-input').fill('open zzz-tidak-ada');
    await list(page).first().waitFor();
    await page.keyboard.press('Enter');
    await page.getByTestId('console').waitFor({ state: 'hidden' });
    await page.getByText('Tidak ada proyek bernama "zzz-tidak-ada"').waitFor({ state: 'visible' });
    assert.equal(await page.getByTestId('project-dialog').isVisible(), false);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('pembaca layar: wilayah status mengumumkan jumlah hasil, dan keadaan kosong hanya sekali', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    // Daftar perintah ikut memuat proyek dari GitHub; tunggu datanya masuk agar jumlah item tidak berubah di tengah tes.
    await page.locator('#projects .card', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    await open(page);
    const status = page.getByTestId('console').getByRole('status');
    const input = page.getByTestId('console-input');
    const total = await list(page).count();
    assert.ok(total >= 20);
    assert.equal((await status.textContent()).trim(), `Hasil: ${total}`);
    assert.equal(await input.getAttribute('aria-expanded'), 'true');
    assert.equal(await input.getAttribute('aria-controls'), 'cmd-list');
    await input.fill('tema');
    const some = await list(page).count();
    assert.ok(some >= 1 && some < total);
    await page.waitForFunction((n) => document.querySelector('[data-testid=console] [role=status]')?.textContent?.trim() === `Hasil: ${n}`, some);
    // tanpa hasil: combobox tidak mengaku mengendalikan daftar yang tidak ada, dan pesan hanya dibaca satu kali
    await input.fill('qwertyuiop');
    assert.equal(await list(page).count(), 0);
    assert.equal(await input.getAttribute('aria-expanded'), 'false');
    assert.equal(await input.getAttribute('aria-controls'), null);
    assert.equal(await input.getAttribute('aria-activedescendant'), null);
    assert.match(await status.textContent(), /Tidak ada perintah yang cocok/);
    assert.equal(await page.locator('.console__empty').getAttribute('aria-hidden'), 'true');
    // Home dan End menggerakkan kursor di kolom ketik, bukan pilihan (pola combobox yang dapat diedit)
    await input.fill('abc');
    await page.keyboard.press('Home');
    await page.keyboard.type('X');
    assert.equal(await input.inputValue(), 'Xabc');
    await page.keyboard.press('End');
    await page.keyboard.type('Y');
    assert.equal(await input.inputValue(), 'XabcY');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('kueri tak dikenal menampilkan keadaan kosong; "help" mengembalikan seluruh daftar', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await open(page);
    const input = page.getByTestId('console-input');
    await input.fill('qwertyuiop');
    assert.equal(await list(page).count(), 0);
    await page.locator('.console__empty').waitFor({ state: 'visible' });
    assert.match(await page.locator('.console__empty').textContent(), /Tidak ada perintah yang cocok/);
    await input.fill('help');
    const withHelp = await list(page).count();
    assert.ok(withHelp >= 1);
    await page.keyboard.press('Enter');
    // "help" mengosongkan kueri dan menjaga konsol tetap terbuka
    assert.equal(await input.inputValue(), '');
    assert.equal(await page.getByTestId('console').isVisible(), true);
    assert.ok((await list(page).count()) >= 20);
  } finally {
    await ctx.close();
  }
});

test('klik perintah dengan mouse menjalankannya; konsol terbuka lagi dengan kueri bersih', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await open(page);
    await page.getByTestId('console-input').fill('kontak');
    await list(page).filter({ hasText: /Pergi ke Kontak/ }).click();
    await waitS(page, 8);
    assert.equal(await hash(page), '#contact');
    await open(page);
    assert.equal(await page.getByTestId('console-input').inputValue(), '');
  } finally {
    await ctx.close();
  }
});

test('konsol tetap bisa dipakai tanpa WebGL (hanya UI)', async () => {
  const { ctx, page } = await openPage(browser, server.url, { noWebgl: true });
  try {
    assert.equal(await html(page, 'data-scene'), 'nowebgl');
    await open(page);
    await page.getByTestId('console-input').fill('tentang');
    await page.keyboard.press('Enter');
    await waitS(page, 1);
    assert.equal(await hash(page), '#about');
  } finally {
    await ctx.close();
  }
});
