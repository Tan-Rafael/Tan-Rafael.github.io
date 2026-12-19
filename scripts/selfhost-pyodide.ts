/**
 * Menyalin runtime Pyodide dari node_modules/pyodide ke public/pyodide/ supaya playground Python tidak bergantung pada
 * CDN (privasi, jaringan kantor/sekolah yang memblokir CDN, atau ingin situs bisa jalan tanpa pihak ketiga).
 *
 * Pakai:
 *   npm run pyodide:selfhost                      (menyalin ke public/pyodide, tidak ikut Git)
 *   npm run pyodide:selfhost -- --out dist/pyodide
 * Lalu bangun situs dengan:  VITE_PYODIDE_BASE=pyodide/ npm run build
 * (path relatif dihitung dari base situs, jadi benar di akar domain maupun sub-path GitHub Pages).
 *
 * Yang disalin hanya inti runtime + pustaka standar Python (sekitar 13 MB). Paket pihak ketiga (numpy dan sebagainya)
 * tidak ikut; tanpa itu playground tetap menjalankan semua kode Python murni.
 * Pyodide berlisensi MPL-2.0; berkas disalin tanpa diubah dan NOTICE.txt ikut ditulis.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { siteConfig } from '../src/config/site.ts';

/** Berkas yang dibutuhkan pyodide.js untuk start (kolam loadPyodide dengan indexURL). */
export const RUNTIME_FILES = ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'] as const;

export interface SelfhostResult {
  version: string;
  out: string;
  copied: { name: string; bytes: number }[];
  warnings: string[];
}

export function selfhost(opts: { out: string; pkgDir?: string; expectVersion?: string }): SelfhostResult {
  const pkgDir = opts.pkgDir ?? path.dirname(createRequire(import.meta.url).resolve('pyodide/package.json'));
  const pkgJson = path.join(pkgDir, 'package.json');
  if (!fs.existsSync(pkgJson)) throw new Error(`Paket pyodide tidak ditemukan di ${pkgDir}. Jalankan "npm ci" dulu.`);
  const version = String((JSON.parse(fs.readFileSync(pkgJson, 'utf8')) as { version?: string }).version ?? 'tidak diketahui');

  const missing = RUNTIME_FILES.filter((f) => !fs.existsSync(path.join(pkgDir, f)));
  if (missing.length) throw new Error(`Berkas runtime tidak ada di ${pkgDir}: ${missing.join(', ')}`);

  const warnings: string[] = [];
  if (opts.expectVersion && opts.expectVersion !== version) {
    warnings.push(`versi paket npm (${version}) berbeda dari siteConfig.pyodideVersion (${opts.expectVersion}); runtime yang di-host sendiri memakai ${version}.`);
  }

  const out = path.resolve(opts.out);
  fs.mkdirSync(out, { recursive: true });
  const copied = RUNTIME_FILES.map((name) => {
    fs.copyFileSync(path.join(pkgDir, name), path.join(out, name));
    return { name, bytes: fs.statSync(path.join(out, name)).size };
  });
  fs.writeFileSync(
    path.join(out, 'NOTICE.txt'),
    `Pyodide ${version} (https://pyodide.org), lisensi MPL-2.0 (https://github.com/pyodide/pyodide/blob/main/LICENSE).\nBerkas di folder ini disalin tanpa perubahan dari paket npm "pyodide" oleh skrip pyodide:selfhost.\n`,
  );
  return { version, out, copied, warnings };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const i = process.argv.indexOf('--out');
  const out = i > -1 && process.argv[i + 1] ? process.argv[i + 1] : 'public/pyodide';
  try {
    const r = selfhost({ out, expectVersion: siteConfig.pyodideVersion });
    const mb = (r.copied.reduce((s, f) => s + f.bytes, 0) / 1024 / 1024).toFixed(1);
    console.log(`Pyodide ${r.version} disalin ke ${path.relative(process.cwd(), r.out) || r.out} (${r.copied.length} berkas, ${mb} MB).`);
    for (const w of r.warnings) console.warn(`Peringatan: ${w}`);
    console.log('Bangun situs dengan VITE_PYODIDE_BASE=pyodide/ agar playground memakai salinan ini.');
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
