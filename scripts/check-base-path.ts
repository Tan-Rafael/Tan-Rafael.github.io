/**
 * Memeriksa hasil build terhadap base path GitHub Pages.
 *
 * Situs proyek (https://<user>.github.io/<repo>/) berjalan di sub-path. Satu saja rujukan "/aset" yang
 * mengabaikan base akan 404 di produksi tetapi tampak normal saat dev. Skrip ini menangkapnya sebelum deploy.
 *
 * Pakai:
 *   npm run check:base -- --dir dist --base /nama-repo/ [--site https://user.github.io]
 * Bawaan: --dir dist, --base dari VITE_BASE (atau "/"), --site dari VITE_SITE_URL (opsional).
 * Keluar dengan kode 1 bila ada masalah.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizeBase } from '../src/config/base.ts';

export interface CheckOptions {
  dir: string;
  base: string;
  /** Origin situs (mis. https://user.github.io). Bila diisi, URL absolut di index.html, robots.txt, dan sitemap.xml ikut diperiksa. */
  site?: string;
}

export interface CheckResult {
  problems: string[];
  stats: { references: number; files: number };
}

/** Kode pihak ketiga yang disalin apa adanya (bukan kode kita); tidak diperiksa isinya. */
const VENDOR_PREFIXES = ['pyodide/'];
const KNOWN_ROOT_NAMES = ['assets', 'data', 'pyodide', 'py-worker.js', 'favicon.svg', 'og.png', 'robots.txt', 'sitemap.xml'];
const TEXT_EXT = new Set(['.js', '.mjs', '.css', '.html', '.json', '.svg', '.txt', '.xml', '.webmanifest']);

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Memetakan rujukan dari HTML ke path relatif terhadap folder build. null = bukan rujukan lokal. */
function toLocal(ref: string, base: string, site: string | undefined, problems: string[], where: string): string | null {
  const v = ref.trim();
  if (!v || v.startsWith('#') || /^(data|mailto|tel|javascript|blob):/i.test(v) || v.startsWith('//')) return null;
  let p = v;
  if (/^https?:\/\//i.test(v)) {
    if (!site || !v.startsWith(site)) return null; // tautan luar
    p = v.slice(site.length) || '/';
    if (!p.startsWith('/')) return null; // mis. origin lain berawalan sama
    if (!p.startsWith(base)) {
      problems.push(`${where}: URL absolut "${v}" tidak berada di bawah ${site}${base}`);
      return null;
    }
  }
  p = p.split('#')[0].split('?')[0];
  if (p.startsWith('/')) {
    if (!p.startsWith(base)) {
      problems.push(`${where}: rujukan "${v}" mengabaikan base "${base}" (akan 404 di GitHub Pages)`);
      return null;
    }
    return decodeURIComponent(p.slice(base.length));
  }
  return decodeURIComponent(path.posix.normalize(p));
}

export function checkBuild(opts: CheckOptions): CheckResult {
  const base = normalizeBase(opts.base);
  const site = opts.site ? opts.site.replace(/\/+$/, '') : undefined;
  const dir = path.resolve(opts.dir);
  const problems: string[] = [];
  const stats = { references: 0, files: 0 };

  const indexPath = path.join(dir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return { problems: [`index.html tidak ada di ${opts.dir} (jalankan build dulu)`], stats };
  }
  const files = walk(dir);
  stats.files = files.length;
  const exists = (rel: string) => fs.existsSync(path.join(dir, rel)) && fs.statSync(path.join(dir, rel)).isFile();

  // 1) rujukan di index.html harus memakai base dan menunjuk berkas yang ada
  const html = fs.readFileSync(indexPath, 'utf8');
  const re = /\b(?:href|src|content)=(["'])(.*?)\1/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const raw = m[2];
    // atribut content berisi teks biasa (judul, deskripsi); hanya yang berbentuk path atau URL yang relevan
    if (m[0].startsWith('content=') && !/^(\/|https?:\/\/)/.test(raw)) continue;
    const local = toLocal(raw, base, site, problems, 'index.html');
    if (local === null) continue;
    stats.references++;
    if (local === '' || local.endsWith('/')) continue; // halaman utama atau folder
    if (!exists(local)) problems.push(`index.html: "${raw}" menunjuk berkas yang tidak ada (${local})`);
  }

  // 2) rujukan "/nama" mentah di JS, CSS, dan HTML (mengabaikan base) bila situs tidak di akar domain
  if (base !== '/') {
    // Nama di akar build + nama yang selalu mungkin dirujuk kode (data/ dan pyodide/ baru ada bila dibuat saat build)
    const rootNames = [
      ...new Set([
        ...KNOWN_ROOT_NAMES,
        ...fs
          .readdirSync(dir, { withFileTypes: true })
          .map((e) => e.name)
          .filter((n) => n !== 'index.html'),
      ]),
    ];
    if (rootNames.length) {
      const lit = new RegExp(`(["'\`(=]|\\s)/(${rootNames.map(escapeRe).join('|')})(?=[/"'\`)?#\\s]|$)`, 'g');
      for (const f of files) {
        if (!TEXT_EXT.has(path.extname(f)) || ['robots.txt', 'sitemap.xml'].includes(path.basename(f))) continue;
        const rel = path.relative(dir, f).split(path.sep).join('/');
        // data JSON hasil build bukan kode; yang diperiksa hanya kode dan markup milik kita
        if (rel.endsWith('.json') || rel.endsWith('.svg') || VENDOR_PREFIXES.some((v) => rel.startsWith(v))) continue;
        const text = fs.readFileSync(f, 'utf8');
        const seen = new Set<string>();
        for (let m = lit.exec(text); m; m = lit.exec(text)) {
          const key = `/${m[2]}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const ctx = text.slice(Math.max(0, m.index - 24), m.index + m[0].length + 30).replace(/\s+/g, ' ');
          problems.push(`${rel}: rujukan "${key}…" tanpa base "${base}" (…${ctx}…)`);
        }
      }
    }
  }

  // 3) robots.txt dan sitemap.xml (hanya bila origin situs diketahui)
  if (site) {
    const want = `${site}${base}`;
    const robots = path.join(dir, 'robots.txt');
    if (fs.existsSync(robots)) {
      const line = fs.readFileSync(robots, 'utf8').split(/\r?\n/).find((l) => /^sitemap:/i.test(l));
      if (line && !line.replace(/^sitemap:\s*/i, '').startsWith(want)) problems.push(`robots.txt: baris Sitemap harus diawali ${want} (ditemukan: ${line})`);
    }
    const sitemap = path.join(dir, 'sitemap.xml');
    if (fs.existsSync(sitemap)) {
      const locs = [...fs.readFileSync(sitemap, 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
      for (const l of locs) if (!l.startsWith(want)) problems.push(`sitemap.xml: <loc> harus diawali ${want} (ditemukan: ${l})`);
      if (!locs.length) problems.push('sitemap.xml: tidak ada <loc>');
    }
  }

  // 4) sisa alamat dev yang bocor ke build
  for (const f of files) {
    if (!TEXT_EXT.has(path.extname(f))) continue;
    const rel = path.relative(dir, f).split(path.sep).join('/');
    if (VENDOR_PREFIXES.some((v) => rel.startsWith(v))) continue;
    const text = fs.readFileSync(f, 'utf8');
    if (/https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(text) && !rel.startsWith('assets/')) problems.push(`${rel}: berisi alamat localhost/127.0.0.1`);
    if (/__(?:PAGE_URL|SEO_TITLE|SEO_DESCRIPTION|SEO_KEYWORDS|NAME|HANDLE|GITHUB_URL)__/.test(text)) problems.push(`${rel}: masih ada penanda __…__ yang belum diganti`);
  }

  return { problems, stats };
}

function parseArgs(argv: string[]): CheckOptions {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i > -1 ? argv[i + 1] : undefined;
  };
  return {
    dir: get('--dir') ?? 'dist',
    base: get('--base') ?? process.env.VITE_BASE ?? '/',
    site: get('--site') ?? process.env.VITE_SITE_URL ?? undefined,
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  const { problems, stats } = checkBuild(opts);
  const where = `${path.relative(process.cwd(), path.resolve(opts.dir)) || '.'} dengan base ${normalizeBase(opts.base)}`;
  if (problems.length) {
    console.error(`Base path BERMASALAH (${where}): ${problems.length} temuan`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`Base path OK (${where}): ${stats.files} berkas, ${stats.references} rujukan di index.html diperiksa.`);
}
