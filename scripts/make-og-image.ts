/**
 * Membuat gambar pratinjau sosial 1200x630 (public/og.png) dari templat HTML + SVG.
 * Deterministik: tanpa angka acak, tanpa jaringan, font diambil dari node_modules.
 * Isi teks hanya fakta yang sudah dikonfirmasi (nama, handle, Python, menuju AI Engineer).
 *
 * Pakai:   npm run og              (menulis public/og.png)
 *          npx tsx scripts/make-og-image.ts --out /path/lain.png
 * Syarat:  Playwright + Chromium (npx playwright install chromium).
 * Hasil dikecilkan menjadi PNG berpalet (lihat scripts/lib/png8.ts) supaya ringan di pratinjau WhatsApp dan sejenisnya.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shrinkPng } from './lib/png8.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const W = 1200;
const H = 630;

interface PwPage {
  setContent(html: string, o?: { waitUntil?: 'load' }): Promise<void>;
  evaluate<T>(fn: () => T | Promise<T>): Promise<T>;
  screenshot(o: { type: 'png'; clip: { x: number; y: number; width: number; height: number } }): Promise<Buffer>;
}
interface PwBrowser {
  newPage(o: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<PwPage>;
  close(): Promise<void>;
}
interface PwModule {
  chromium: { launch(): Promise<PwBrowser> };
}
interface SiteInfo {
  name: string;
  handle: string;
  githubUrl: string;
}

/** Isi dibaca dari src/config/site.ts supaya tidak ada nama yang tertulis dua kali. */
async function loadSite(): Promise<SiteInfo> {
  const src = fs.readFileSync(path.join(root, 'src/config/site.ts'), 'utf8');
  const pick = (key: string): string => {
    const m = src.match(new RegExp(`\\b${key}:\\s*'([^']+)'`));
    if (!m) throw new Error(`Tidak menemukan "${key}" di src/config/site.ts`);
    return m[1];
  };
  return { name: pick('name'), handle: pick('handle'), githubUrl: pick('githubUrl') };
}

function fontFace(family: string, file: string, weight: string): string {
  const buf = fs.readFileSync(path.join(root, 'node_modules', file));
  return `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2');}`;
}

/** PRNG kecil dan tetap (mulberry32) agar gambar selalu sama. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ikosahedron: 12 titik, 30 rusuk. */
function icosahedron(): { v: number[][]; edges: number[][] } {
  const t = (1 + Math.sqrt(5)) / 2;
  const raw = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const len = Math.hypot(1, t);
  const v = raw.map(([x, y, z]) => [x / len, y / len, z / len]);
  const edges: number[][] = [];
  for (let i = 0; i < v.length; i++) {
    for (let j = i + 1; j < v.length; j++) {
      const d = Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]);
      if (Math.abs(d - 2 / len) < 1e-6) edges.push([i, j]);
    }
  }
  return { v, edges };
}

function rotate([x, y, z]: number[], ax: number, ay: number): number[] {
  const cy = Math.cos(ay), sy = Math.sin(ay);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cx = Math.cos(ax), sx = Math.sin(ax);
  const y2 = y * cx - z1 * sx;
  const z2 = y * sx + z1 * cx;
  return [x1, y2, z2];
}

function wire({ cx, cy, r, ax, ay, stroke, width, dots }: { cx: number; cy: number; r: number; ax: number; ay: number; stroke: string; width: number; dots: boolean }): string {
  const { v, edges } = icosahedron();
  const p = v.map((pt) => {
    const [x, y, z] = rotate(pt, ax, ay);
    const k = 3.2 / (3.2 - z * 0.9); // perspektif ringan
    return { x: cx + x * r * k, y: cy + y * r * k, z };
  });
  let out = '';
  for (const [i, j] of edges) {
    const z = (p[i].z + p[j].z) / 2;
    const o = 0.22 + 0.62 * ((z + 1) / 2);
    out += `<line x1="${p[i].x.toFixed(1)}" y1="${p[i].y.toFixed(1)}" x2="${p[j].x.toFixed(1)}" y2="${p[j].y.toFixed(1)}" stroke="${stroke}" stroke-width="${width}" stroke-opacity="${o.toFixed(2)}" stroke-linecap="round"/>`;
  }
  if (dots) {
    for (const q of p) {
      const o = 0.35 + 0.65 * ((q.z + 1) / 2);
      out += `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${(2.4 + 1.6 * ((q.z + 1) / 2)).toFixed(1)}" fill="${stroke}" fill-opacity="${o.toFixed(2)}"/>`;
    }
  }
  return out;
}

/** Jaringan saraf latar: simpul tetap + rusuk antar simpul berdekatan. */
function network(): string {
  const rand = rng(20261216);
  const nodes: { x: number; y: number; s: number }[] = [];
  while (nodes.length < 54) {
    const x = 520 + rand() * (W - 520);
    const y = 12 + rand() * (H - 24);
    // beri jarak minimum supaya sebaran merata
    if (nodes.every((n) => Math.hypot(n.x - x, n.y - y) > 62)) nodes.push({ x, y, s: 0.5 + rand() });
    if (nodes.length > 400) break;
  }
  let out = '';
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
      if (d < 118) out += `<line x1="${nodes[i].x.toFixed(1)}" y1="${nodes[i].y.toFixed(1)}" x2="${nodes[j].x.toFixed(1)}" y2="${nodes[j].y.toFixed(1)}" stroke="#8fe9ff" stroke-opacity="${(0.1 * (1 - d / 140)).toFixed(3)}" stroke-width="1"/>`;
    }
  }
  for (const n of nodes) out += `<circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${(1.4 * n.s).toFixed(1)}" fill="#8fe9ff" fill-opacity="${(0.16 + 0.12 * n.s).toFixed(2)}"/>`;
  return out;
}

/** Jendela kode melayang: bilah garis berwarna + beberapa baris Python generik. */
type CodeLine = string | [number, number, string];
function codeWindow({ x, y, w, h, rot, lines, dim = 1 }: { x: number; y: number; w: number; h: number; rot: number; lines: CodeLine[]; dim?: number }): string {
  const pad = 14;
  const bar = 22;
  let body = '';
  lines.forEach((ln, i) => {
    const ty = bar + 20 + i * 17;
    if (typeof ln === 'string') {
      body += `<text x="${pad}" y="${ty}" style="white-space:pre" font-family="OGMono" font-size="11.5" fill="#dfe9f5" fill-opacity="0.92">${ln}</text>`;
    } else {
      // baris abstrak: [indent, panjang, warna]
      body += `<rect x="${pad + ln[0] * 12}" y="${ty - 8}" width="${ln[1]}" height="5" rx="2.5" fill="${ln[2]}" fill-opacity="0.7"/>`;
    }
  });
  return `<g transform="translate(${x} ${y}) rotate(${rot})" opacity="${dim}">
    <rect width="${w}" height="${h}" rx="10" fill="#0b1320" fill-opacity="0.9" stroke="#8fe9ff" stroke-opacity="0.38"/>
    <path d="M0 ${bar} H${w}" stroke="#8fe9ff" stroke-opacity="0.16"/>
    <circle cx="14" cy="11" r="3" fill="#ffb02e" fill-opacity="0.9"/><circle cx="25" cy="11" r="3" fill="#8fe9ff" fill-opacity="0.55"/><circle cx="36" cy="11" r="3" fill="#8da0b8" fill-opacity="0.5"/>
    ${body}
  </g>`;
}

function buildHtml({ name, handle, githubUrl }: SiteInfo): string {
  const fonts =
    fontFace('OGMono', '@fontsource-variable/martian-mono/files/martian-mono-latin-wght-normal.woff2', '100 800') +
    fontFace('OGSans', '@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2', '400 900');

  const cx = 920;
  const cy = 312;
  const core =
    wire({ cx, cy, r: 168, ax: 0.42, ay: 0.62, stroke: '#8fe9ff', width: 1.5, dots: true }) +
    wire({ cx, cy, r: 82, ax: -0.5, ay: 1.1, stroke: '#ffb02e', width: 1.3, dots: false });

  const ring = (rot: number, o: number, dash: string) =>
    `<ellipse cx="${cx}" cy="${cy}" rx="262" ry="82" transform="rotate(${rot} ${cx} ${cy})" fill="none" stroke="#8fe9ff" stroke-opacity="${o}" stroke-width="1.2"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;

  const host = githubUrl.replace(/^https?:\/\//, '');
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <radialGradient id="glow" cx="${cx / W}" cy="${cy / H}" r="0.55">
        <stop offset="0" stop-color="#1a4a63" stop-opacity="0.62"/>
        <stop offset="0.45" stop-color="#10283d" stop-opacity="0.32"/>
        <stop offset="1" stop-color="#090f19" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="fade" x1="0" x2="1">
        <stop offset="0" stop-color="#090f19" stop-opacity="1"/>
        <stop offset="0.42" stop-color="#090f19" stop-opacity="0.86"/>
        <stop offset="0.62" stop-color="#090f19" stop-opacity="0"/>
      </linearGradient>
      <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#8fe9ff" stroke-opacity="0.045"/></pattern>
    </defs>
    <rect width="${W}" height="${H}" fill="#090f19"/>
    <rect width="${W}" height="${H}" fill="url(#grid)"/>
    <rect width="${W}" height="${H}" fill="url(#glow)"/>
    ${network()}
    ${ring(-16, 0.2, '')}
    ${ring(-16, 0.5, '2 7')}
    ${core}
    ${codeWindow({ x: 1002, y: 78, w: 168, h: 92, rot: 5, lines: ['class Neuron:', '  def fire(self):', [1, 60, '#8fe9ff'], [1, 38, '#ffb02e']] })}
    ${codeWindow({ x: 718, y: 452, w: 172, h: 92, rot: -6, lines: [[0, 74, '#ffb02e'], [1, 98, '#8fe9ff'], [1, 52, '#8da0b8'], [0, 66, '#8fe9ff']], dim: 0.96 })}
    <rect width="${W}" height="${H}" fill="url(#fade)"/>
    <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="#8fe9ff" stroke-opacity="0.18"/>
  </svg>`;

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${fonts}
    html,body{margin:0;padding:0;background:#090f19;width:${W}px;height:${H}px;overflow:hidden}
    .art{position:absolute;inset:0}
    .copy{position:absolute;left:72px;top:0;bottom:0;width:640px;display:flex;flex-direction:column;justify-content:center;color:#dfe9f5}
    .host{font:500 19px/1 OGMono,monospace;color:#8da0b8;letter-spacing:0.01em;margin:0 0 30px}
    .host b{color:#ffb02e;font-weight:500}
    h1{font:800 92px/0.98 OGSans,system-ui,sans-serif;letter-spacing:-0.025em;margin:0 0 26px;color:#f3f8ff}
    .role{font:600 34px/1.25 OGSans,system-ui,sans-serif;color:#8fe9ff;margin:0}
    .role i{display:inline-block;width:15px;height:30px;background:#ffb02e;vertical-align:-4px;margin-left:10px;border-radius:2px}
    .sub{font:400 22px/1.4 OGSans,system-ui,sans-serif;color:#9fb1c8;margin:14px 0 0}
    .foot{position:absolute;left:72px;bottom:44px;font:500 17px/1 OGMono,monospace;color:#8da0b8}
  </style></head><body>
    <div class="art">${svg}</div>
    <div class="copy">
      <p class="host"><b>~/</b>${handle.toLowerCase()}</p>
      <h1>${name}</h1>
      <p class="role">Python, menuju AI Engineer<i></i></p>
      <p class="sub">Portfolio 3D interaktif &nbsp;/&nbsp; Interactive 3D portfolio</p>
    </div>
    <div class="foot">${host}</div>
  </body></html>`;
}

async function main() {
  const argOut = process.argv.indexOf('--out');
  const out = path.resolve(argOut > -1 ? process.argv[argOut + 1] : path.join(root, 'public/og.png'));

  let chromium: PwModule['chromium'];
  try {
    ({ chromium } = require('playwright') as PwModule);
  } catch {
    console.error('Playwright belum terpasang. Jalankan: npm i -D playwright  lalu  npx playwright install chromium');
    process.exit(1);
  }

  const html = buildHtml(await loadSite());
  let shot: Buffer;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const ok = await page.evaluate(() => document.fonts.check('800 92px OGSans') && document.fonts.check('500 19px OGMono'));
    if (!ok) throw new Error('Font tidak termuat; gambar tidak ditulis.');
    shot = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
  } finally {
    await browser.close();
  }

  // PNG berpalet biasanya 3-4x lebih kecil; dipakai hanya bila memang lebih kecil dan galatnya wajar.
  const small = shrinkPng(shot, { maxColors: 256, dither: 1 });
  const useSmall = small.png.length < shot.length && small.error < 2.5;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, useSmall ? small.png : shot);
  const kb = (n: number) => (n / 1024).toFixed(0);
  console.log(
    `Ditulis: ${path.relative(process.cwd(), out)} (${W}x${H}, ${kb(useSmall ? small.png.length : shot.length)} KB` +
      (useSmall ? `, palet ${small.colors} warna, galat rata-rata ${small.error.toFixed(2)}/255, asli ${kb(shot.length)} KB)` : ', tanpa pengecilan)'),
  );
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
