// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkBuild } from './check-base-path';

const made: string[] = [];

/** Membuat folder build palsu: peta path -> isi. */
function fakeDist(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'basecheck-'));
  made.push(dir);
  for (const [rel, text] of Object.entries(files)) {
    const f = path.join(dir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  }
  return dir;
}
afterEach(() => {
  while (made.length) fs.rmSync(made.pop()!, { recursive: true, force: true });
});

const page = (base: string, site = '') => `<!doctype html><html><head>
<link rel="canonical" href="${site}${base}" />
<link rel="icon" href="${base}favicon.svg" />
<meta property="og:image" content="${site}${base}og.png" />
<meta name="description" content="teks biasa yang bukan path" />
<script type="module" src="${base}assets/app.js"></script>
<link rel="stylesheet" href="${base}assets/app.css" />
</head><body></body></html>`;

const good = (base: string, site = ''): Record<string, string> => ({
  'index.html': page(base, site),
  'favicon.svg': '<svg/>',
  'og.png': 'png',
  'py-worker.js': `self.x = 1;`,
  'assets/app.js': `const w = new Worker("${base}py-worker.js"); fetch("${base}data/github.json");`,
  'assets/app.css': `body{background:url(${base}assets/bg.png)}`,
  'assets/bg.png': 'x',
  'robots.txt': `User-agent: *\nAllow: /\n\nSitemap: ${site}${base}sitemap.xml\n`,
  'sitemap.xml': `<urlset><url><loc>${site}${base}</loc></url></urlset>`,
});

describe('checkBuild', () => {
  it('lolos untuk build sub-path yang benar (termasuk URL absolut, robots, sitemap)', () => {
    const dir = fakeDist(good('/portfolio/', 'https://user.github.io'));
    const r = checkBuild({ dir, base: '/portfolio/', site: 'https://user.github.io' });
    expect(r.problems).toEqual([]);
    expect(r.stats.references).toBeGreaterThanOrEqual(5);
  });

  it('lolos untuk situs di akar domain; "/aset" memang benar di sana', () => {
    const dir = fakeDist(good('/', 'https://user.github.io'));
    expect(checkBuild({ dir, base: '/', site: 'https://user.github.io' }).problems).toEqual([]);
  });

  it('normalisasi base: "portfolio" sama dengan "/portfolio/"', () => {
    const dir = fakeDist(good('/portfolio/'));
    expect(checkBuild({ dir, base: 'portfolio' }).problems).toEqual([]);
  });

  it('menandai rujukan di index.html yang mengabaikan base', () => {
    const files = good('/portfolio/');
    files['index.html'] = page('/'); // dibuat dengan base akar
    const r = checkBuild({ dir: fakeDist(files), base: '/portfolio/' });
    expect(r.problems.some((p) => p.includes('"/favicon.svg" mengabaikan base'))).toBe(true);
    expect(r.problems.some((p) => p.includes('"/assets/app.js" mengabaikan base'))).toBe(true);
  });

  it('menandai berkas yang dirujuk tetapi tidak ada', () => {
    const files = good('/portfolio/');
    delete files['favicon.svg'];
    const r = checkBuild({ dir: fakeDist(files), base: '/portfolio/' });
    expect(r.problems).toEqual([expect.stringContaining('menunjuk berkas yang tidak ada (favicon.svg)')]);
  });

  it('menandai rujukan mentah "/py-worker.js" dan "/data/..." di JS, tetapi bukan yang sudah berbase atau URL luar', () => {
    const files = good('/portfolio/');
    files['assets/app.js'] = [
      `new Worker("/py-worker.js");`,
      `fetch('/data/github.json');`,
      `const ok1 = "/portfolio/py-worker.js";`,
      `const ok2 = "https://cdn.example.com/assets/lib.js";`,
      `const ok3 = "dir/assets/x";`,
    ].join('\n');
    const r = checkBuild({ dir: fakeDist(files), base: '/portfolio/' });
    const msgs = r.problems.join('\n');
    expect(msgs).toContain('assets/app.js: rujukan "/py-worker.js…"');
    expect(msgs).toContain('assets/app.js: rujukan "/data…"');
    expect(r.problems).toHaveLength(2);
  });

  it('menandai url() di CSS yang mengabaikan base', () => {
    const files = good('/portfolio/');
    files['assets/app.css'] = `@font-face{src:url(/assets/bg.png)}`;
    const r = checkBuild({ dir: fakeDist(files), base: '/portfolio/' });
    expect(r.problems).toEqual([expect.stringContaining('assets/app.css: rujukan "/assets…"')]);
  });

  it('memeriksa canonical, robots.txt, dan sitemap.xml terhadap origin situs', () => {
    const files = good('/portfolio/', 'https://user.github.io');
    files['robots.txt'] = 'User-agent: *\nSitemap: https://user.github.io/sitemap.xml\n';
    files['sitemap.xml'] = '<urlset><url><loc>https://user.github.io/</loc></url></urlset>';
    files['index.html'] = page('/portfolio/', 'https://user.github.io').replace('https://user.github.io/portfolio/"', 'https://user.github.io/"');
    const r = checkBuild({ dir: fakeDist(files), base: '/portfolio/', site: 'https://user.github.io' });
    const msgs = r.problems.join('\n');
    expect(msgs).toContain('robots.txt: baris Sitemap harus diawali https://user.github.io/portfolio/');
    expect(msgs).toContain('sitemap.xml: <loc> harus diawali https://user.github.io/portfolio/');
    expect(msgs).toContain('URL absolut "https://user.github.io/" tidak berada di bawah');
  });

  it('tanpa --site, URL absolut dan robots/sitemap tidak dinilai', () => {
    const files = good('/portfolio/', 'https://user.github.io');
    files['sitemap.xml'] = '<urlset><url><loc>https://lain.example/</loc></url></urlset>';
    expect(checkBuild({ dir: fakeDist(files), base: '/portfolio/' }).problems).toEqual([]);
  });

  it('menandai penanda __…__ yang tidak terganti dan alamat localhost yang bocor', () => {
    const files = good('/portfolio/');
    files['index.html'] = page('/portfolio/').replace('</head>', '<meta name="x" content="__PAGE_URL__"></head>');
    files['robots.txt'] += 'Host: http://127.0.0.1:4173/\n';
    const r = checkBuild({ dir: fakeDist(files), base: '/portfolio/' });
    const msgs = r.problems.join('\n');
    expect(msgs).toContain('index.html: masih ada penanda __…__');
    expect(msgs).toContain('robots.txt: berisi alamat localhost/127.0.0.1');
  });

  it('tidak memeriksa isi runtime pihak ketiga di pyodide/ (kode Emscripten penuh string "/data" dan "/home")', () => {
    const files = good('/portfolio/');
    files['pyodide/pyodide.asm.js'] = 'var a="/data"; var b="/assets/x"; fetch("http://127.0.0.1:8000/x"); var c="/home/pyodide";';
    expect(checkBuild({ dir: fakeDist(files), base: '/portfolio/' }).problems).toEqual([]);
  });

  it('melaporkan build yang belum ada', () => {
    const dir = fakeDist({ 'x.txt': 'x' });
    expect(checkBuild({ dir, base: '/' }).problems).toEqual([expect.stringContaining('index.html tidak ada')]);
  });
});
