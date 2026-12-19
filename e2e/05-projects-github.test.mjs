import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startPreview, launch, openPage, waitScene, GH } from './helpers.mjs';

let server, browser;
before(async () => {
  server = await startPreview();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
});

const cards = (page) => page.locator('#projects .card__title');
const titles = async (page) => (await cards(page).allInnerTexts()).map((t) => t.trim());
const count = (page) => page.locator('#projects .count');
const status = (page) => page.locator('#github .status');
const group = (page, name) => page.locator('#projects').getByRole('group', { name, exact: true });
/** Tunggu sampai kartu repo asli (bukan kartu contoh) tampil. */
const ready = (page) => page.locator('#projects .card__title', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
const retry = (page) => page.locator('#github').getByRole('button', { name: 'Coba lagi' });

/** Repo dengan urutan bintang dan urutan terbaru yang sengaja berbeda. */
const sortRepos = () => {
  const day = 86400000;
  const mk = (name, stars, ago) => ({
    name,
    full_name: `Tan-Rafael/${name}`,
    description: `Proyek ${name}`,
    html_url: `https://github.com/Tan-Rafael/${name}`,
    homepage: null,
    language: 'Python',
    topics: [],
    stargazers_count: stars,
    forks_count: 0,
    fork: false,
    archived: false,
    pushed_at: new Date(Date.now() - ago * day).toISOString(),
  });
  return [mk('alfa-baru', 1, 3), mk('beta-populer', 9, 100), mk('gamma-tengah', 4, 10)];
};

test('kartu proyek berasal dari repo publik: fork dan repo profil tidak tampil, urutan bawaan menurut bintang', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await ready(page);
    assert.deepEqual(await titles(page), ['neuro-notes', 'snake-lab', 'inventaris']);
    assert.equal((await count(page).innerText()).trim(), '3 dari 3 proyek');
    assert.equal(await page.locator('#projects .card', { hasText: 'forked-lib' }).count(), 0);
    assert.equal(await page.locator('#projects .card__title', { hasText: /^Tan-Rafael$/ }).count(), 0);
    assert.equal(await page.locator('#projects .badge').count(), 0, 'kartu asli tidak berlabel contoh');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('pencarian menyaring nama, deskripsi dan topik tanpa membedakan huruf besar kecil', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await ready(page);
    const search = page.locator('#project-search');
    await search.fill('NEURAL');
    assert.deepEqual(await titles(page), ['neuro-notes']);
    assert.equal((await count(page).innerText()).trim(), '1 dari 3 proyek');
    await search.fill('laravel');
    assert.deepEqual(await titles(page), ['inventaris']);
    await search.fill('game');
    assert.deepEqual(await titles(page), ['snake-lab']);
    await search.fill('python catatan');
    assert.deepEqual(await titles(page), ['neuro-notes'], 'beberapa kata harus cocok semuanya');
    await search.fill('');
    assert.equal((await titles(page)).length, 3);
  } finally {
    await ctx.close();
  }
});

test('pencarian tanpa hasil menampilkan keadaan kosong dan Hapus filter memulihkan daftar', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await ready(page);
    await page.locator('#project-search').fill('zzz-tidak-ada');
    assert.equal((await titles(page)).length, 0);
    await page.getByText('Tidak ada proyek yang cocok').waitFor({ state: 'visible' });
    assert.equal((await count(page).innerText()).trim(), '0 dari 3 proyek');
    await page.locator('#projects').getByRole('button', { name: 'Hapus filter' }).click();
    assert.equal(await page.locator('#project-search').inputValue(), '');
    assert.equal((await titles(page)).length, 3);
  } finally {
    await ctx.close();
  }
});

test('filter bahasa dan topik: chip menyaring, aria-pressed ikut, bisa digabung dan dilepas', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await ready(page);
    const lang = group(page, 'Bahasa');
    const topic = group(page, 'Topik');
    assert.equal(await lang.getByRole('button', { name: /^Semua/ }).getAttribute('aria-pressed'), 'true');
    const py = lang.getByRole('button', { name: /^Python/ });
    await py.click();
    assert.equal(await py.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await titles(page), ['neuro-notes', 'snake-lab']);
    const game = topic.getByRole('button', { name: /^game/ });
    await game.click();
    assert.deepEqual(await titles(page), ['snake-lab']);
    // bahasa lain bertabrakan dengan topik: tidak ada yang cocok
    await lang.getByRole('button', { name: /^Blade/ }).click();
    assert.equal((await titles(page)).length, 0);
    await lang.getByRole('button', { name: /^Semua/ }).click();
    assert.deepEqual(await titles(page), ['snake-lab']);
    await game.click(); // klik lagi melepas
    assert.equal(await game.getAttribute('aria-pressed'), 'false');
    assert.equal((await titles(page)).length, 3);
    // chip memuat jumlah repo per bahasa dan topik
    assert.match(await py.innerText(), /Python\s*2/);
  } finally {
    await ctx.close();
  }
});

test('urutkan: bintang terbanyak dan baru diperbarui menghasilkan urutan berbeda', async () => {
  const { ctx, page } = await openPage(browser, server.url, { github: null, wait: false });
  try {
    await ctx.route('https://api.github.com/**', (route) => {
      const u = new URL(route.request().url());
      const body = u.pathname.endsWith('/repos') ? sortRepos() : u.pathname.endsWith('/events/public') ? [] : GH.user;
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    });
    await page.reload({ waitUntil: 'load' });
    await waitScene(page);
    await page.locator('#projects .card__title', { hasText: 'alfa-baru' }).waitFor({ state: 'attached', timeout: 20000 });
    await page.locator('#project-sort').selectOption('stars');
    assert.deepEqual(await titles(page), ['beta-populer', 'gamma-tengah', 'alfa-baru']);
    await page.locator('#project-sort').selectOption('recent');
    assert.deepEqual(await titles(page), ['alfa-baru', 'gamma-tengah', 'beta-populer']);
    await page.locator('#project-sort').selectOption('pinned'); // tanpa pin, jatuh ke bintang
    assert.deepEqual(await titles(page), ['beta-populer', 'gamma-tengah', 'alfa-baru']);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('kartu membuka dialog rincian dengan tautan aman, ditutup dengan tombol, fokus kembali ke kartu', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await ready(page);
    const card = page.locator('#projects .card', { hasText: 'neuro-notes' });
    await card.focus();
    await card.click();
    const dlg = page.getByTestId('project-dialog');
    await dlg.waitFor({ state: 'visible' });
    assert.equal(await dlg.getByRole('heading', { level: 2 }).innerText(), 'neuro-notes');
    const text = await dlg.innerText();
    assert.match(text, /Python/);
    assert.match(text, /machine-learning/);
    const link = dlg.getByRole('link', { name: /Buka di GitHub/ });
    assert.equal(await link.getAttribute('href'), 'https://github.com/Tan-Rafael/neuro-notes');
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.match(await link.getAttribute('rel'), /noopener/);
    await dlg.getByRole('button', { name: 'Tutup' }).first().click();
    await dlg.waitFor({ state: 'hidden' });
    assert.equal(await card.evaluate((el) => el === document.activeElement), true, 'fokus kembali ke kartu');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('bahasa Inggris mengubah deskripsi bawaan, hitungan dan label filter', async () => {
  const { ctx, page } = await openPage(browser, server.url, { lang: 'en' });
  try {
    await ready(page);
    assert.equal((await count(page).innerText()).trim(), '3 of 3 projects');
    await page.locator('#projects .card', { hasText: 'inventaris' }).getByText('No description yet.').waitFor();
    assert.equal(await group(page, 'Language').count(), 1);
    await page.locator('#project-search').fill('zzz');
    await page.getByText('No project matches.', { exact: false }).or(page.getByText(/No projects? (match|found)/i)).first().waitFor({ state: 'visible' });
  } finally {
    await ctx.close();
  }
});

test('GitHub langsung: status, statistik, bahasa teratas, peta panas 84 sel dan catatan aktivitas', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await ready(page);
    await status(page).getByText('Langsung dari GitHub').waitFor();
    const stats = page.locator('#github .stats > div');
    assert.deepEqual((await stats.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), ['Repo publik 4', 'Bintang diterima 8', 'Pengikut 2']);
    const langs = (await page.locator('#github .langs li').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    assert.deepEqual(langs, ['Python 67%', 'Blade 33%']);
    assert.equal(await page.locator('#github .heat i').count(), 84);
    const heat = page.locator('#github .heat');
    assert.equal(await heat.getAttribute('role'), 'img');
    assert.match(await heat.getAttribute('aria-label'), /60 kontribusi/);
    await page.locator('#github .activity .note').getByText(/60 kontribusi dalam 12 minggu/).waitFor();
    const link = page.locator('#github').getByRole('link', { name: /profil/i });
    assert.equal(await link.getAttribute('href'), 'https://github.com/Tan-Rafael');
    assert.match(await link.getAttribute('rel'), /noopener/);
    assert.equal(await retry(page).count(), 0, 'tanpa tombol coba lagi saat data segar');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('akun tanpa repo publik: status kosong, kartu contoh berlabel, dan catatan yang jujur', async () => {
  const { ctx, page } = await openPage(browser, server.url, { github: 'empty' });
  try {
    await status(page).getByText('Belum ada data publik').waitFor({ timeout: 20000 });
    assert.deepEqual(await titles(page), ['Proyek contoh 1', 'Proyek contoh 2', 'Proyek contoh 3', 'Proyek contoh 4']);
    assert.equal(await page.locator('#projects .badge', { hasText: 'contoh' }).count(), 4);
    await page.locator('#projects .note').getByText('Belum ada repositori publik').waitFor();
    // kartu contoh tidak punya tautan palsu
    await page.locator('#projects .card').first().click();
    const dlg = page.getByTestId('project-dialog');
    await dlg.waitFor({ state: 'visible' });
    await dlg.getByText('Ini kartu contoh, jadi belum ada tautan.').waitFor();
    assert.equal(await dlg.getByRole('link', { name: /Buka di GitHub/ }).count(), 0);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

for (const [mode, text] of [
  ['ratelimit', 'Batas permintaan GitHub tercapai'],
  ['error', 'Tidak bisa menjangkau GitHub'],
  ['offline', 'Tidak bisa menjangkau GitHub'],
]) {
  test(`GitHub ${mode}: pesan jelas, kartu contoh dengan catatan kegagalan, Coba lagi memulihkan`, async () => {
    const { ctx, page, gh } = await openPage(browser, server.url, { github: mode });
    try {
      await status(page).getByText(text).waitFor({ timeout: 20000 });
      assert.equal(await retry(page).count(), 1);
      assert.equal(await page.locator('#github .stats').count(), 0, 'tidak ada angka karangan');
      assert.equal(await page.locator('#github .heat').count(), 0);
      assert.equal((await titles(page))[0], 'Proyek contoh 1');
      await page.locator('#projects .note').getByText('belum bisa dimuat dari GitHub').waitFor();
      assert.equal(await page.locator('#projects .note', { hasText: 'Belum ada repositori publik' }).count(), 0, 'jangan bilang repo tidak ada saat gagal memuat');
      // pulihkan API lalu coba lagi
      gh.mode = 'ok';
      await retry(page).click();
      await status(page).getByText('Langsung dari GitHub').waitFor({ timeout: 20000 });
      await ready(page);
      assert.equal(await retry(page).count(), 0);
      assert.deepEqual(await titles(page), ['neuro-notes', 'snake-lab', 'inventaris']);
      assert.equal(await page.locator('#github .heat i').count(), 84);
      assert.deepEqual(page.problems, []);
    } finally {
      await ctx.close();
    }
  });
}

test('kunjungan kedua memakai cache lokal tanpa permintaan baru ke GitHub', async () => {
  const { ctx, page, gh } = await openPage(browser, server.url);
  try {
    await ready(page);
    const before = gh.calls.length;
    assert.ok(before >= 1, 'kunjungan pertama memanggil API');
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem('gh3d:v1:tan-rafael') ?? 'null'));
    assert.ok(cache && cache.data && typeof cache.savedAt === 'number', 'cache tersimpan');
    await page.reload({ waitUntil: 'load' });
    await waitScene(page);
    await ready(page);
    await status(page).getByText(/Dari cache/).waitFor();
    assert.equal(gh.calls.length, before, 'tidak ada permintaan baru');
    assert.deepEqual(await titles(page), ['neuro-notes', 'snake-lab', 'inventaris']);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('GitHub gagal setelah cache kedaluwarsa: data lama tetap tampil dan ditandai, Coba lagi menyegarkan', async () => {
  const { ctx, page, gh } = await openPage(browser, server.url);
  try {
    await ready(page);
    await page.evaluate(() => {
      const k = 'gh3d:v1:tan-rafael';
      const rec = JSON.parse(localStorage.getItem(k));
      rec.savedAt = Date.now() - 3 * 3600 * 1000;
      localStorage.setItem(k, JSON.stringify(rec));
    });
    gh.mode = 'error';
    await page.reload({ waitUntil: 'load' });
    await waitScene(page);
    await status(page).getByText(/Data lama ditampilkan/).waitFor({ timeout: 20000 });
    assert.equal(await retry(page).count(), 1);
    assert.deepEqual(await titles(page), ['neuro-notes', 'snake-lab', 'inventaris'], 'data lama tetap dipakai');
    assert.equal(await page.locator('#github .stats > div').count(), 3);
    gh.mode = 'ok';
    await retry(page).click();
    await status(page).getByText('Langsung dari GitHub').waitFor({ timeout: 20000 });
    assert.equal(await retry(page).count(), 0);
    // Respons 500 yang kita picu sendiri dicatat browser sebagai "Failed to load resource": itu wajar, selain itu harus bersih.
    assert.deepEqual(
      page.problems.filter((p) => !/Failed to load resource.*api\.github\.com/.test(p)),
      [],
    );
  } finally {
    await ctx.close();
  }
});

test('snapshot saat build dipakai bila API tidak terjangkau', async () => {
  // Ambil data nyata hasil adaptor dari cache kunjungan pertama, lalu sajikan sebagai data/github.json.
  const first = await openPage(browser, server.url);
  let snapshot;
  try {
    await ready(first.page);
    snapshot = await first.page.evaluate(() => JSON.parse(localStorage.getItem('gh3d:v1:tan-rafael')).data);
  } finally {
    await first.ctx.close();
  }
  const { ctx, page } = await openPage(browser, server.url, { github: 'offline', wait: false });
  try {
    await ctx.route('**/data/github.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }));
    await page.reload({ waitUntil: 'load' });
    await waitScene(page);
    await ready(page);
    await status(page).getByText(/Snapshot tersimpan/).waitFor({ timeout: 20000 });
    assert.equal(await retry(page).count(), 0);
    assert.equal(await page.locator('#github .stats > div').count(), 3);
    assert.deepEqual(await titles(page), ['neuro-notes', 'snake-lab', 'inventaris']);
  } finally {
    await ctx.close();
  }
});
