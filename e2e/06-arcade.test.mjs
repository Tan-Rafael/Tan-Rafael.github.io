import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startPreview, launch, openPage, waitS } from './helpers.mjs';

let server, browser;
before(async () => {
  server = await startPreview();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.stop();
});

const goArcade = async (page) => {
  await page.getByTestId('nav-arcade').click();
  await waitS(page, 6);
};
const primary = (page) => page.getByTestId('snake-primary');
const label = async (page) => (await primary(page).innerText()).trim();
const over = (page) => page.locator('.snake__over');
const num = async (page, id) => Number((await page.getByTestId(id).innerText()).trim());
const bestStored = (page) => page.evaluate(() => localStorage.getItem('c3d:snake-best'));

/* ===================== Snake ===================== */

test('Snake: papan, label aksesibel, tombol Mulai/Jeda/Lanjut dan spasi mengatur permainan', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await goArcade(page);
    const canvas = page.getByTestId('snake-canvas');
    assert.equal(await canvas.getAttribute('role'), 'application');
    assert.match(await canvas.getAttribute('aria-label'), /Papan permainan Snake/);
    assert.equal(await label(page), 'Mulai');
    assert.equal(await num(page, 'snake-score'), 0);
    assert.equal(await num(page, 'snake-best'), 0);
    await primary(page).click();
    assert.equal(await label(page), 'Jeda');
    assert.equal(await canvas.evaluate((el) => el === document.activeElement), true, 'fokus pindah ke papan agar tombol panah langsung bekerja');
    await page.keyboard.press(' ');
    assert.equal(await label(page), 'Lanjut');
    // saat dijeda tidak ada gerakan: permainan tidak boleh berakhir meski ditunggu lebih lama dari jarak ke tembok
    await page.waitForTimeout(2600);
    assert.equal(await over(page).count(), 0);
    await page.keyboard.press('Enter');
    assert.equal(await label(page), 'Jeda');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Snake: berbalik 180 derajat diabaikan, belokan sah diterima, tembok mengakhiri permainan', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await goArcade(page);
    await primary(page).click();
    await page.keyboard.press('ArrowLeft'); // ular bergerak ke kanan: berbalik ke kiri harus diabaikan
    await page.waitForTimeout(900);
    assert.equal(await over(page).count(), 0, 'berbalik arah tidak boleh membunuh ular');
    assert.equal(await label(page), 'Jeda');
    await page.keyboard.press('ArrowUp');
    await over(page).waitFor({ state: 'visible', timeout: 15000 });
    assert.match(await over(page).innerText(), /Permainan selesai: \d+/);
    assert.equal(await label(page), 'Main lagi');
    // setelah selesai, tombol arah tidak menghidupkannya lagi; hanya Main lagi
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(400);
    assert.equal(await over(page).count(), 1);
    await primary(page).click();
    assert.equal(await over(page).count(), 0);
    assert.equal(await label(page), 'Jeda');
    assert.equal(await num(page, 'snake-score'), 0);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Snake: makan menaikkan skor, skor tertinggi tersimpan dan dipulihkan setelah muat ulang', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await goArcade(page);
    // Makanan pertama diletakkan tepat di depan kepala ular: indeks sel bebas 164 dari 317 (baris-utama).
    // Math.random hanya dipakai Snake dan pemilihan rute denyut jaringan saraf, jadi konstanta aman.
    await page.evaluate(() => {
      Math.random = () => 0.5189;
    });
    await page.getByTestId('tab-python').click();
    await page.getByTestId('tab-snake').click();
    assert.equal(await num(page, 'snake-best'), 0);
    await primary(page).click();
    await over(page).waitFor({ state: 'visible', timeout: 20000 });
    const score = await num(page, 'snake-score');
    assert.ok(score >= 1, `ular makan makanan di depannya (skor ${score})`);
    assert.equal(await num(page, 'snake-best'), score);
    assert.equal(await bestStored(page), String(score));
    assert.match(await over(page).innerText(), new RegExp(`Permainan selesai: ${score}`));
    await page.reload({ waitUntil: 'load' });
    await goArcade(page);
    assert.equal(await num(page, 'snake-best'), score, 'skor tertinggi bertahan setelah muat ulang');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Snake: skor tertinggi lama tidak ditimpa oleh permainan yang lebih rendah', async () => {
  const { ctx, page } = await openPage(browser, server.url, { storage: { 'c3d:snake-best': '9' } });
  try {
    await goArcade(page);
    assert.equal(await num(page, 'snake-best'), 9);
    await primary(page).click();
    await page.keyboard.press('ArrowUp');
    await over(page).waitFor({ state: 'visible', timeout: 15000 });
    assert.ok((await num(page, 'snake-score')) < 9);
    assert.equal(await num(page, 'snake-best'), 9);
    assert.equal(await bestStored(page), '9');
  } finally {
    await ctx.close();
  }
});

test('Snake: nilai skor tertinggi yang rusak di penyimpanan dianggap nol tanpa error', async () => {
  const { ctx, page } = await openPage(browser, server.url, { storage: { 'c3d:snake-best': 'bukan-angka' } });
  try {
    await goArcade(page);
    assert.equal(await num(page, 'snake-best'), 0);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Snake: dijeda otomatis saat papan keluar dari layar dan tidak berjalan di latar', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await goArcade(page);
    await primary(page).click();
    assert.equal(await label(page), 'Jeda');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction(() => document.querySelector('[data-testid=snake-primary]')?.textContent?.trim() === 'Lanjut', null, { timeout: 15000 });
    await page.waitForTimeout(2500);
    await goArcade(page);
    assert.equal(await label(page), 'Lanjut');
    assert.equal(await over(page).count(), 0, 'tidak mati selagi di luar layar');
  } finally {
    await ctx.close();
  }
});

test('Snake: papan arah D-pad hanya muncul di layar sentuh', async () => {
  const desktop = await openPage(browser, server.url);
  try {
    await goArcade(desktop.page);
    assert.equal(await desktop.page.locator('.dpad').isVisible(), false);
  } finally {
    await desktop.ctx.close();
  }
  const { ctx, page } = await openPage(browser, server.url, { mobile: true, width: 390, height: 844 });
  try {
    await page.evaluate(() => {
      location.hash = '#arcade';
    });
    await waitS(page, 6);
    assert.equal(await page.locator('.dpad').isVisible(), true);
    const box = await page.getByRole('button', { name: 'Atas' }).boundingBox();
    assert.ok(box.width >= 40 && box.height >= 40, `target sentuh cukup besar (${box.width}x${box.height})`);
    await page.getByRole('button', { name: 'Atas' }).tap(); // belokan pertama sekaligus memulai
    assert.equal(await label(page), 'Jeda');
    await over(page).waitFor({ state: 'visible', timeout: 15000 });
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Snake: geser di papan (swipe) memutar ular di layar sentuh', async () => {
  const { ctx, page } = await openPage(browser, server.url, { mobile: true, width: 390, height: 844 });
  try {
    await page.evaluate(() => {
      location.hash = '#arcade';
    });
    await waitS(page, 6);
    await page.getByTestId('snake-primary').tap();
    await page.evaluate(() => {
      const el = document.querySelector('[data-testid=snake-canvas]');
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const mk = (type, cy) => {
        const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: cy });
        return new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t], targetTouches: type === 'touchend' ? [] : [t] });
      };
      el.dispatchEvent(mk('touchstart', y));
      el.dispatchEvent(mk('touchend', y - 80));
    });
    // geser ke atas -> menabrak tembok atas, permainan berakhir
    await over(page).waitFor({ state: 'visible', timeout: 15000 });
  } finally {
    await ctx.close();
  }
});

test('Tab arcade: panah, Home dan End memindahkan pilihan, panel yang tak aktif tersembunyi', async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await goArcade(page);
    const snake = page.getByTestId('tab-snake');
    const py = page.getByTestId('tab-python');
    assert.equal(await snake.getAttribute('aria-selected'), 'true');
    assert.equal(await py.getAttribute('tabindex'), '-1');
    await snake.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await py.getAttribute('aria-selected'), 'true');
    assert.equal(await py.evaluate((el) => el === document.activeElement), true);
    assert.equal(await page.locator('#panel-python').isVisible(), true);
    assert.equal(await page.locator('#panel-snake').isVisible(), false);
    await page.keyboard.press('Home');
    assert.equal(await snake.getAttribute('aria-selected'), 'true');
    await page.keyboard.press('End');
    assert.equal(await py.getAttribute('aria-selected'), 'true');
    await page.keyboard.press('ArrowRight'); // melingkar
    assert.equal(await snake.getAttribute('aria-selected'), 'true');
  } finally {
    await ctx.close();
  }
});

/* ===================== Playground Python (Pyodide) ===================== */

const RUN_TIMEOUT = 120000;
const pyStatus = (page) => page.getByTestId('py-status');
const pyOut = (page) => page.getByTestId('py-out');
const pyRun = (page) => page.getByTestId('py-run');
const pyStop = (page) => page.getByTestId('py-stop');
const setCode = (page, code) => page.locator('#py-code').fill(code);
const outText = async (page) => (await pyOut(page).innerText()).trim();
const waitOut = (page, re, timeout = RUN_TIMEOUT) =>
  page.waitForFunction(
    ([src, flags]) => new RegExp(src, flags).test((document.querySelector('[data-testid=py-out]')?.textContent ?? '').trim()), // keluaran selalu diakhiri baris baru
    [re.source, re.flags],
    { timeout },
  );

test('Python: contoh bawaan berjalan di browser, keluaran benar, lalu kode baru, Ctrl+Enter dan Reset kode', { timeout: 300000 }, async () => {
  const { ctx, page, py } = await openPage(browser, server.url, { pyodide: true });
  try {
    await page.evaluate(() => {
      location.hash = '#arcade/python';
    });
    await waitS(page, 6);
    assert.equal(await page.getByTestId('tab-python').getAttribute('aria-selected'), 'true');
    const code = page.locator('#py-code');
    assert.match(await code.inputValue(), /class Neuron/);
    assert.equal(await page.getByLabel('Kode Python').count(), 1, 'editor punya label');
    await pyStatus(page).getByText(/Berjalan di browsermu/).waitFor();
    assert.equal(await pyStop(page).isDisabled(), true);
    assert.equal(py.length, 0, 'runtime tidak diunduh sebelum pengguna menjalankan kode');

    await pyRun(page).click();
    await pyStatus(page).getByText('Memuat runtime Python').waitFor();
    assert.equal(await pyRun(page).isDisabled(), true);
    assert.equal(await pyStop(page).isDisabled(), false);
    await waitOut(page, /output: 0\.7116/);
    await pyStatus(page).getByText(/Selesai dalam \d+ md/).waitFor({ timeout: 30000 });
    assert.equal(await pyRun(page).isDisabled(), false);
    assert.equal(await pyStop(page).isDisabled(), true);

    // worker yang sama dipakai lagi tanpa memuat ulang runtime
    const hitsAfterFirst = py.length;
    await setCode(page, 'print(sum(range(101)))');
    await pyRun(page).click();
    await waitOut(page, /^5050$/);
    await code.fill("print('halo', 3 * 7)");
    await code.press('Control+Enter');
    await waitOut(page, /^halo 21$/);
    assert.equal(py.length, hitsAfterFirst, 'tidak ada unduhan baru untuk jalankan berikutnya');

    // Reset kode mengembalikan contoh dan menonaktifkan dirinya sendiri
    const reset = page.getByRole('button', { name: 'Reset kode' });
    assert.equal(await reset.isDisabled(), false);
    await reset.click();
    assert.match(await code.inputValue(), /class Neuron/);
    assert.equal(await reset.isDisabled(), true);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Python: kesalahan menampilkan traceback dan status yang jelas, bukan layar kosong', { timeout: 300000 }, async () => {
  const { ctx, page } = await openPage(browser, server.url, { pyodide: true });
  try {
    await page.evaluate(() => {
      location.hash = '#arcade/python';
    });
    await waitS(page, 6);
    await setCode(page, 'print("sebelum")\nprint(1 / 0)');
    await pyRun(page).click();
    await waitOut(page, /ZeroDivisionError/);
    assert.match(await outText(page), /sebelum/);
    await pyStatus(page).getByText(/Berhenti karena kesalahan/).waitFor({ timeout: 30000 });
    // sintaks salah
    await setCode(page, 'def rusak(:\n    pass');
    await pyRun(page).click();
    await waitOut(page, /SyntaxError/);
    assert.equal(await pyRun(page).isDisabled(), false, 'bisa dicoba lagi');
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Python: Hentikan memutus program tanpa akhir, UI tetap responsif, lalu bisa jalan lagi', { timeout: 300000 }, async () => {
  const { ctx, page } = await openPage(browser, server.url, { pyodide: true });
  try {
    await page.evaluate(() => {
      location.hash = '#arcade/python';
    });
    await waitS(page, 6);
    await setCode(page, 'print("mulai")\nwhile True:\n    pass');
    await pyRun(page).click();
    await waitOut(page, /^mulai$/);
    await pyStatus(page).getByText('Berjalan').waitFor();
    assert.equal(await pyStop(page).isDisabled(), false);
    // halaman tetap merespons selagi Python berputar: ganti tema lewat tombol
    await page.getByTestId('theme-cycle').click();
    await pyStop(page).click();
    await pyStatus(page).getByText('Dihentikan').waitFor();
    assert.equal(await pyRun(page).isDisabled(), false);
    assert.equal(await pyStop(page).isDisabled(), true);
    await setCode(page, 'print("lagi")');
    await pyRun(page).click();
    await waitOut(page, /^lagi$/);
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Python: keluaran yang sangat panjang dipotong dan halaman tidak membeku', { timeout: 300000 }, async () => {
  const { ctx, page } = await openPage(browser, server.url, { pyodide: true });
  try {
    await page.evaluate(() => {
      location.hash = '#arcade/python';
    });
    await waitS(page, 6);
    await setCode(page, 'for i in range(6000):\n    print("baris nomor", i)');
    await pyRun(page).click();
    await waitOut(page, /\[keluaran dipotong\]/);
    const text = await pyOut(page).innerText();
    assert.ok(text.length < 25000, `keluaran dibatasi (${text.length} karakter)`);
    await pyStatus(page).getByText(/Selesai dalam/).waitFor({ timeout: 30000 });
    assert.deepEqual(page.problems, []);
  } finally {
    await ctx.close();
  }
});

test('Python: runtime tidak terjangkau menampilkan pesan gagal dan bisa dicoba lagi', { timeout: 180000 }, async () => {
  const { ctx, page } = await openPage(browser, server.url);
  try {
    await ctx.route('https://cdn.jsdelivr.net/**', (route) => route.abort('failed'));
    await page.evaluate(() => {
      location.hash = '#arcade/python';
    });
    await waitS(page, 6);
    await pyRun(page).click();
    await pyStatus(page).getByText(/Python gagal dimulai/).waitFor({ timeout: 60000 });
    assert.equal(await pyRun(page).isDisabled(), false, 'tombol Jalankan aktif lagi');
    assert.equal(await pyStop(page).isDisabled(), true);
    assert.equal(await outText(page), '');
  } finally {
    await ctx.close();
  }
});
