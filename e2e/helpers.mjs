// Pembantu uji e2e: server preview dari build produksi, browser, tiruan API GitHub, dan Pyodide lokal.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const IDS = ['hero', 'about', 'skills', 'projects', 'github', 'roadmap', 'arcade', 'journey', 'contact'];

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

/** Menjalankan `vite preview` untuk folder build. Hanya proses ini yang dihentikan saat selesai. */
export async function startPreview({ dir = 'dist', base = '/' } = {}) {
  if (!fs.existsSync(path.join(ROOT, dir, 'index.html'))) throw new Error(`Build belum ada: jalankan "npm run build" dulu (${dir}/index.html tidak ditemukan)`);
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', dir, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    env: { ...process.env, VITE_BASE: base },
    stdio: 'ignore',
  });
  const origin = `http://127.0.0.1:${port}`;
  const url = origin + base;
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return { url, origin, port, stop: () => child.kill('SIGTERM') };
    } catch {
      /* belum siap */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  child.kill('SIGTERM');
  throw new Error('Server preview tidak mau start');
}

export const launch = () => chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/* ---------- tiruan API GitHub ---------- */
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
export const GH = {
  user: { login: 'Tan-Rafael', name: 'Chen Cai Lian', bio: null, avatar_url: 'https://avatars.githubusercontent.com/u/1', followers: 2, following: 1, public_repos: 5, created_at: '2022-01-02T00:00:00Z', html_url: 'https://github.com/Tan-Rafael' },
  repos: () => [
    { name: 'neuro-notes', full_name: 'Tan-Rafael/neuro-notes', description: 'Catatan belajar neural network dengan Python.', html_url: 'https://github.com/Tan-Rafael/neuro-notes', homepage: null, language: 'Python', topics: ['python', 'machine-learning'], stargazers_count: 5, forks_count: 1, pushed_at: daysAgo(2), created_at: daysAgo(200), fork: false, archived: false },
    { name: 'snake-lab', full_name: 'Tan-Rafael/snake-lab', description: 'Eksperimen game Snake.', html_url: 'https://github.com/Tan-Rafael/snake-lab', homepage: null, language: 'Python', topics: ['python', 'game'], stargazers_count: 2, forks_count: 0, pushed_at: daysAgo(9), created_at: daysAgo(150), fork: false, archived: false },
    { name: 'inventaris', full_name: 'Tan-Rafael/inventaris', description: null, html_url: 'https://github.com/Tan-Rafael/inventaris', homepage: null, language: 'Blade', topics: ['laravel'], stargazers_count: 1, forks_count: 0, pushed_at: daysAgo(40), created_at: daysAgo(300), fork: false, archived: false },
    { name: 'forked-lib', full_name: 'Tan-Rafael/forked-lib', description: 'fork', html_url: 'https://github.com/Tan-Rafael/forked-lib', homepage: null, language: 'Go', topics: [], stargazers_count: 0, forks_count: 0, pushed_at: daysAgo(5), created_at: daysAgo(100), fork: true, archived: false },
    { name: 'Tan-Rafael', full_name: 'Tan-Rafael/Tan-Rafael', description: 'profil', html_url: 'https://github.com/Tan-Rafael/Tan-Rafael', homepage: null, language: null, topics: [], stargazers_count: 0, forks_count: 0, pushed_at: daysAgo(1), created_at: daysAgo(100), fork: false, archived: false },
  ],
  events: () => Array.from({ length: 24 }, (_, i) => ({ id: String(i), type: 'PushEvent', created_at: daysAgo(i * 2 + 0.2), payload: { size: 1 + (i % 4) } })),
};

/** mode: ok | empty | ratelimit | error | offline. Mengembalikan penghitung permintaan. */
export async function mockGithub(ctx, mode = 'ok') {
  const state = { mode, calls: [] };
  await ctx.route('https://api.github.com/**', async (route) => {
    const u = new URL(route.request().url());
    state.calls.push(u.pathname);
    if (state.mode === 'offline') return route.abort('failed');
    if (state.mode === 'error') return route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"boom"}' });
    if (state.mode === 'ratelimit') {
      return route.fulfill({
        status: 403,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-ratelimit-remaining,x-ratelimit-reset', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800) },
        body: '{"message":"API rate limit exceeded"}',
      });
    }
    let body;
    if (u.pathname.endsWith('/events/public')) body = state.mode === 'empty' ? [] : GH.events();
    else if (u.pathname.endsWith('/repos')) body = state.mode === 'empty' ? [] : GH.repos();
    else body = state.mode === 'empty' ? { ...GH.user, public_repos: 0, followers: 0 } : GH.user;
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  return state;
}

/** Pyodide dilayani dari node_modules/pyodide supaya uji tidak butuh jsDelivr. */
export async function mockPyodide(ctx, version = '0.29.5') {
  const dir = path.join(ROOT, 'node_modules/pyodide');
  const types = { '.js': 'application/javascript', '.mjs': 'application/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.zip': 'application/zip', '.whl': 'application/octet-stream' };
  const hits = [];
  await ctx.route(`https://cdn.jsdelivr.net/pyodide/v${version}/full/**`, async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    const file = path.join(dir, name);
    hits.push(name);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': types[path.extname(name)] ?? 'application/octet-stream' }, body: fs.readFileSync(file) });
  });
  return hits;
}

const NOISE = [/GPU stall/i, /ReadPixels/i, /GroupMarkerNotSet/i];

/**
 * Membuka halaman dalam konteks baru. Mengumpulkan error/peringatan konsol ke `page.problems`.
 * opsi: width,height,mobile,theme(dark|light),motion(auto|on|off),lang(id|en),reduced,github(mode|null),pyodide,noWebgl,seed(false untuk lewati seeding),locale(mis. 'id-ID'),extraInit(fungsi atau string untuk addInitScript)
 */
export async function openPage(browser, url, o = {}) {
  const { width = 1440, height = 900, mobile = false, theme = 'dark', motion = 'auto', lang = 'id', reduced = false, github = 'ok', pyodide = false, noWebgl = false, seed = true, wait = true, storage = {}, locale, extraInit } = o;
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: 1,
    colorScheme: theme === 'light' ? 'light' : 'dark',
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    permissions: ['clipboard-read', 'clipboard-write'],
    ...(locale ? { locale } : {}),
  });
  const gh = github ? await mockGithub(ctx, github) : null;
  const py = pyodide ? await mockPyodide(ctx) : null;
  await ctx.addInitScript(
    ({ seed, theme, motion, lang, noWebgl, storage }) => {
      try {
        if (seed && localStorage.getItem('c3d:settings') === null) {
          localStorage.setItem('c3d:settings', JSON.stringify({ lang, theme, motion, intensity: 0.7, sway: false, quality: 'auto' }));
        }
        for (const [k, v] of Object.entries(storage)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
      } catch {
        /* abaikan */
      }
      if (noWebgl) {
        const orig = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          if (/webgl/i.test(String(type))) return null;
          return orig.call(this, type, ...rest);
        };
      }
    },
    { seed, theme, motion, lang, noWebgl, storage },
  );
  if (extraInit) await ctx.addInitScript(extraInit);
  const page = await ctx.newPage();
  page.problems = [];
  page.on('console', (m) => {
    if (!['error', 'warning'].includes(m.type())) return;
    const text = m.text();
    if (NOISE.some((r) => r.test(text))) return;
    const loc = m.location()?.url ?? '';
    // 404 untuk snapshot opsional data/github.json dan kegagalan yang memang dipicu tiruan GitHub bukan bug
    if (/Failed to load resource/.test(text) && (/data\/github\.json/.test(loc) || (github && github !== 'ok' && /api\.github\.com/.test(loc)))) return;
    page.problems.push(`${m.type()}: ${text.slice(0, 300)} @ ${loc.slice(0, 120)}`);
  });
  page.on('pageerror', (e) => page.problems.push(`pageerror: ${e.message}`));
  await page.goto(url, { waitUntil: 'load' });
  if (wait) await waitScene(page);
  return { ctx, page, gh, py };
}

export const waitScene = (page, timeout = 60000) =>
  page.waitForFunction(() => ['ready', 'nowebgl', 'lost'].includes(document.documentElement.dataset.scene || ''), null, { timeout });

/** Gulir ke tengah dataran seksi, lalu tunggu progres tenang. */
export async function scrollToSection(page, id) {
  const k = IDS.indexOf(id);
  await page.evaluate((id) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    window.scrollTo(0, Math.max(0, r.top + window.scrollY + Math.max(0, (r.height - window.innerHeight) / 2)));
  }, id);
  await page.waitForFunction((k) => Math.abs(parseFloat(document.documentElement.style.getPropertyValue('--s') || '0') - k) < 0.05, k, { timeout: 30000 });
}

export const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme);
export const bg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
export const hOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

export const waitS = (page, k, tol = 0.05) =>
  page.waitForFunction(([k, tol]) => Math.abs(parseFloat(document.documentElement.style.getPropertyValue('--s') || '0') - k) < tol, [k, tol], { timeout: 30000 });
export const hash = (page) => page.evaluate(() => location.hash);

/**
 * Selisih rata-rata per kanal (0..255) antara dua tangkapan layar PNG. Dihitung di halaman kosong terpisah
 * supaya tidak bergantung pada paket tambahan dan tidak tersentuh CSP aplikasi.
 */
export async function meanDiff(page, a, b) {
  const tmp = await page.context().newPage();
  try {
    return await tmp.evaluate(async ([a64, b64]) => {
      const load = async (s) => {
        const blob = await (await fetch('data:image/png;base64,' + s)).blob();
        const bmp = await createImageBitmap(blob);
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        const x = c.getContext('2d');
        x.drawImage(bmp, 0, 0);
        return x.getImageData(0, 0, bmp.width, bmp.height).data;
      };
      const [da, db] = await Promise.all([load(a64), load(b64)]);
      if (da.length !== db.length) return 255;
      let sum = 0;
      for (let i = 0; i < da.length; i += 4) sum += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
      return sum / (da.length / 4) / 3;
    }, [a.toString('base64'), b.toString('base64')]);
  } finally {
    await tmp.close();
  }
}

/**
 * Persentil luminans relatif (WCAG) piksel pada tangkapan PNG. `lo` dan `hi` adalah persentil ke-5 dan ke-95,
 * sehingga garis tipis atau partikel tunggal di belakang teks tidak mendominasi hasil, tetapi latar yang
 * memang cerah atau gelap di sebagian besar area tetap terhitung.
 */
export async function lumaStats(page, buf) {
  const tmp = await page.context().newPage();
  try {
    return await tmp.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const x = c.getContext('2d');
      x.drawImage(bmp, 0, 0);
      const d = x.getImageData(0, 0, bmp.width, bmp.height).data;
      const lin = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      const ls = [];
      for (let i = 0; i < d.length; i += 4) ls.push(0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
      ls.sort((a, b) => a - b);
      const at = (p) => ls[Math.min(ls.length - 1, Math.floor(p * ls.length))];
      return { lo: at(0.05), mid: at(0.5), hi: at(0.95) };
    }, buf.toString('base64'));
  } finally {
    await tmp.close();
  }
}

/** Luminans relatif dari string warna CSS `rgb(r, g, b)` atau `rgba(...)`. */
export function cssLuminance(css) {
  const [r, g, b] = css.match(/[\d.]+/g).map(Number);
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Rasio kontras terburuk antara teks berluminans `text` dan latar yang luminansnya berkisar `lo`..`hi`. */
export function worstContrast(text, { lo, hi }) {
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return text >= lo && text <= hi ? 1 : Math.min(ratio(text, lo), ratio(text, hi));
}
