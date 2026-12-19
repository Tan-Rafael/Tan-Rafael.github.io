import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { startPreview, launch, openPage, waitScene, waitS, GH } from './helpers.mjs';

let server, browser, tmp;
before(async () => {
  server = await startPreview();
  browser = await launch();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-e2e-'));
});
after(async () => {
  await browser?.close();
  server?.stop();
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const POPPLER = !spawnSync('pdftotext', ['-v']).error;
const cv = (page) => page.getByTestId('cv');
const headings = (page) => cv(page).locator('h2').allTextContents();
const cvText = async (page) => (await cv(page).textContent()).replace(/\s+/g, ' ').trim();
const toPrint = (page) => page.emulateMedia({ media: 'print' });

/** Elemen yang masih punya kotak tampil di luar CV (selain leluhurnya). Saat cetak harus kosong. */
const strayVisible = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-testid="cv"]');
    return [...document.body.querySelectorAll('*')]
      .filter((n) => !el.contains(n) && !n.contains(el) && n.getClientRects().length > 0)
      .map((n) => n.tagName.toLowerCase() + (typeof n.className === 'string' && n.className ? '.' + n.className.split(' ')[0] : ''));
  });

/** Membuat PDF dari halaman (Chromium memakai media cetak dan @page milik situs) lalu menganalisisnya. */
async function makePdf(page, name) {
  const file = path.join(tmp, name + '.pdf');
  await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
  const raw = fs.readFileSync(file).toString('latin1');
  const pages = (raw.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  const box = raw.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  const text = POPPLER ? spawnSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' }).stdout : null;
  const info = POPPLER ? spawnSync('pdfinfo', [file], { encoding: 'utf8' }).stdout : null;
  return { file, pages, width: box ? Number(box[1]) : NaN, height: box ? Number(box[2]) : NaN, text, info };
}

/** Repo GitHub palsu dengan bentuk yang sama seperti fixture standar, untuk uji beban CV. */
function heavyRepos() {
  const base = GH.repos()[0];
  const longName = 'r' + '-abcdefghij'.repeat(9); // 100 karakter tanpa spasi (batas nama repo GitHub)
  return Array.from({ length: 30 }, (_, i) => {
    const name = i === 0 ? longName : `repo-${String(i).padStart(2, '0')}`;
    return {
      ...base,
      name,
      full_name: `Tan-Rafael/${name}`,
      html_url: `https://github.com/Tan-Rafael/${name}`,
      description: 'Deskripsi yang sangat panjang untuk menguji CV satu halaman. '.repeat(6).trim().slice(0, 350),
      stargazers_count: 500 - i,
      fork: false,
      pushed_at: new Date(Date.now() - i * 86400000).toISOString(),
    };
  });
}

async function withHeavyGithub(ctx) {
  const repos = heavyRepos();
  await ctx.route('https://api.github.com/**', (route) => {
    const u = new URL(route.request().url());
    const body = u.pathname.endsWith('/repos') ? repos : u.pathname.endsWith('/events/public') ? [] : GH.user;
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  return repos;
}

test('di layar CV tersembunyi dari tampilan dan dari pembaca layar', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    assert.equal(await cv(page).count(), 1);
    assert.equal(await cv(page).isVisible(), false);
    assert.equal(await cv(page).getAttribute('aria-hidden'), 'true');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="cv"]')).display), 'none');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('media cetak: hanya CV yang tampil, latar putih, teks gelap, tanpa elemen situs', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await toPrint(page);
    assert.equal(await cv(page).isVisible(), true);
    assert.deepEqual(await strayVisible(page), [], 'tidak ada elemen situs yang ikut tercetak');
    const look = await page.evaluate(() => {
      const c = document.querySelector('[data-testid="cv"]');
      return { bodyBg: getComputedStyle(document.body).backgroundColor, htmlBg: getComputedStyle(document.documentElement).backgroundColor, color: getComputedStyle(c).color, display: getComputedStyle(c).display };
    });
    assert.equal(look.bodyBg, 'rgb(255, 255, 255)');
    assert.equal(look.htmlBg, 'rgb(255, 255, 255)');
    assert.equal(look.display, 'block');
    const [r, g, b] = look.color.match(/\d+/g).map(Number);
    assert.ok(r < 60 && g < 60 && b < 60, `teks CV gelap (${look.color})`);
    // kembali ke layar: tampilan situs pulih
    await page.emulateMedia({ media: 'screen' });
    assert.equal(await cv(page).isVisible(), false);
    assert.equal(await page.locator('.layers').isVisible(), true);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('isi CV (Indonesia): hanya fakta nyata, entri contoh tidak ikut', async () => {
  const { ctx, page } = await openPage(browser, server.url, { lang: 'id' });
  try {
    await page.locator('#projects .card__title', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    const cards = await page.locator('#projects .card__title').allTextContents();
    const text = await cvText(page);
    assert.match(text, /Chen Cai Lian/);
    assert.match(text, /github\.com\/Tan-Rafael/);
    assert.match(text, /@Tan-Rafael/);
    assert.deepEqual(await headings(page), ['Profil', 'Skill', 'Proyek pilihan', 'Kontak']);
    // skill: hanya yang terkonfirmasi (Python). NumPy, Pandas, dst. masih contoh
    const skillSection = await cv(page).locator('section', { has: page.locator('h2', { hasText: 'Skill' }) }).locator('p').textContent();
    assert.equal(skillSection.trim(), 'Python');
    // proyek: hanya repo nyata dari GitHub, selalu bagian dari yang tampil di seksi Proyek
    const titles = await cv(page).locator('section li b').evaluateAll((els) => els.map((e) => e.textContent.trim()));
    const projectTitles = titles.filter((t) => t !== 'GitHub');
    assert.ok(projectTitles.includes('neuro-notes'), 'repo nyata muncul');
    assert.ok(projectTitles.length <= 5, 'paling banyak lima proyek');
    for (const t of projectTitles) assert.ok(cards.includes(t), `proyek CV "${t}" memang tampil di seksi Proyek`);
    // tidak ada penanda contoh dan tonggak kosong
    assert.doesNotMatch(text, /contoh|sample|Tonggak|20XX|NumPy|Pandas|PyTorch|scikit/i);
    assert.match(text, /Dibuat dari situs profil pada/);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('isi CV (English): judul bagian dan peran mengikuti bahasa', async () => {
  const { ctx, page } = await openPage(browser, server.url, { lang: 'en' });
  try {
    await page.locator('#projects .card__title', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    assert.deepEqual(await headings(page), ['Profile', 'Skills', 'Selected projects', 'Contact']);
    const text = await cvText(page);
    assert.match(text, /Generated from the profile site on/);
    assert.match(text, /I'm Chen Cai Lian/);
    assert.doesNotMatch(text, /Dibuat dari|Proyek pilihan/);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('akun tanpa repo publik: bagian proyek dan perjalanan dihilangkan, tidak ada kartu contoh di CV', async () => {
  const { ctx, page } = await openPage(browser, server.url, { github: 'empty' });
  try {
    await page.locator('#projects .note').waitFor({ state: 'attached' });
    const sampleTitles = await page.locator('#projects .card__title').allTextContents();
    assert.ok(sampleTitles.length > 0, 'kartu contoh tampil di situs');
    const text = await cvText(page);
    assert.deepEqual(await headings(page), ['Profil', 'Skill', 'Kontak']);
    for (const t of sampleTitles) assert.ok(!text.includes(t), `judul contoh "${t}" tidak masuk CV`);
    assert.match(text, /Chen Cai Lian/);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('PDF: satu halaman A4 berisi CV saja, tanpa elemen situs', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await page.locator('#projects .card__title', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
    const pdf = await makePdf(page, 'normal');
    assert.equal(pdf.pages, 1, 'CV muat satu halaman');
    assert.ok(Math.abs(pdf.width - 595.28) < 1.5 && Math.abs(pdf.height - 841.89) < 1.5, `ukuran A4 (${pdf.width} x ${pdf.height})`);
    if (POPPLER) {
      assert.match(pdf.info, /Pages:\s+1\b/);
      assert.match(pdf.info, /A4/);
      const t = pdf.text.replace(/\s+/g, ' ');
      for (const must of ['Chen Cai Lian', 'github.com/Tan-Rafael', 'neuro-notes', 'Python']) assert.ok(t.includes(must), `PDF memuat "${must}"`);
      for (const h of ['PROFIL', 'SKILL', 'PROYEK PILIHAN', 'KONTAK']) assert.ok(t.toUpperCase().includes(h), `PDF memuat bagian ${h}`);
      // tidak ada sisa tampilan situs (kata "Snake" sah: itu deskripsi repo snake-lab, jadi tidak diperiksa)
      assert.doesNotMatch(t, /Ctrl\+K|Roadmap|Pengaturan|Cetak CV|Mode intip|contoh|NumPy|Tonggak/i);
    }
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

/** Merender halaman PDF pertama menjadi abu-abu (PGM) pada resolusi rendah dan memberi akses piksel. */
function rasterize(file) {
  const prefix = file.replace(/\.pdf$/, '');
  const run = spawnSync('pdftoppm', ['-r', '24', '-gray', '-f', '1', '-l', '1', file, prefix]);
  assert.equal(run.status, 0, 'pdftoppm berhasil');
  const out = fs.readdirSync(path.dirname(file)).find((f) => f.startsWith(path.basename(prefix) + '-') && f.endsWith('.pgm'));
  const buf = fs.readFileSync(path.join(path.dirname(file), out));
  const m = /^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(buf.subarray(0, 40).toString('latin1'));
  const [start, w, h] = [m[0].length, Number(m[1]), Number(m[2])];
  return { w, h, at: (x, y) => buf[start + y * w + x], dark: buf.subarray(start).filter((v) => v < 110).length };
}

test('PDF dengan grafik latar aktif: margin halaman putih walau tema situs gelap', { skip: !POPPLER && 'poppler-utils tidak terpasang' }, async () => {
  for (const theme of ['dark', 'light']) {
    const { ctx, page } = await openPage(browser, server.url, { theme });
    try {
      await page.locator('#projects .card__title', { hasText: 'neuro-notes' }).waitFor({ state: 'attached', timeout: 20000 });
      const { file } = await makePdf(page, `margin-${theme}`); // printBackground: true, seperti pilihan "Grafik latar" di dialog cetak
      const px = rasterize(file);
      for (const [x, y] of [[0, 0], [px.w - 1, 0], [0, px.h - 1], [px.w - 1, px.h - 1], [1, Math.floor(px.h / 2)], [Math.floor(px.w / 2), 1], [Math.floor(px.w / 2), px.h - 2]]) {
        assert.ok(px.at(x, y) >= 250, `tema ${theme}: piksel margin (${x},${y}) putih, nilainya ${px.at(x, y)}`);
      }
      assert.ok(px.dark > 20, `tema ${theme}: teks CV tergambar (${px.dark} piksel gelap)`);
      assert.ok(px.dark / (px.w * px.h) < 0.2, `tema ${theme}: halaman tidak didominasi warna gelap`);
    } finally {
      await ctx.close();
    }
  }
});

test('PDF tetap satu halaman walau repo banyak, deskripsi maksimal, dan nama repo 100 karakter', async () => {
  const { ctx, page } = await openPage(browser, server.url, { github: null, wait: false });
  try {
    const repos = await withHeavyGithub(ctx);
    await page.reload({ waitUntil: 'load' });
    await waitScene(page);
    await page.locator('#projects .card__title', { hasText: 'repo-01' }).waitFor({ state: 'attached', timeout: 20000 });
    const li = await cv(page).locator('section li').count();
    assert.ok(li <= 5 + 1, `CV membatasi proyek (ditemukan ${li} butir termasuk kontak)`);
    const pdf = await makePdf(page, 'heavy');
    assert.equal(pdf.pages, 1, 'tetap satu halaman');
    if (POPPLER) {
      const flat = pdf.text.replace(/\s+/g, '');
      assert.ok(flat.includes(repos[0].name), 'nama repo 100 karakter tercetak utuh (tidak terpotong)');
      assert.ok(!flat.includes('repo-29'), 'repo di luar lima teratas tidak ikut');
    }
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('semua pintu cetak memanggil window.print, dan judul dokumen jadi nama berkas yang rapi', async () => {
  const { ctx, page } = await openPage(browser, server.url, {
    extraInit: () => {
      window.__prints = 0;
      window.print = () => {
        window.__prints++;
      };
    },
  });
  try {
    const prints = () => page.evaluate(() => window.__prints);
    await page.locator('.controls').getByRole('button', { name: 'Cetak CV' }).click();
    assert.equal(await prints(), 1, 'tombol di bilah kontrol');
    await page.keyboard.press('Control+k');
    await page.getByTestId('console-input').fill('print');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__prints === 2);
    await page.getByTestId('nav-contact').click();
    await waitS(page, 8);
    await page.locator('#contact').getByRole('button', { name: 'Cetak CV satu halaman' }).click();
    assert.equal(await prints(), 3, 'tombol di seksi Kontak');
    // judul dokumen dipakai browser sebagai nama berkas PDF
    const original = await page.title();
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    assert.equal(await page.title(), 'Chen Cai Lian - Curriculum vitae');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    assert.equal(await page.title(), original, 'judul semula dipulihkan');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});
