// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RUNTIME_FILES, selfhost } from './selfhost-pyodide';
import { siteConfig } from '../src/config/site';

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'selfhost-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  while (dirs.length) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('selfhost', () => {
  it('menyalin runtime sungguhan dari node_modules dan versinya sama dengan yang dipatok di siteConfig', () => {
    const out = path.join(tmp(), 'pyodide');
    const r = selfhost({ out, expectVersion: siteConfig.pyodideVersion });
    expect(r.version).toBe(siteConfig.pyodideVersion);
    expect(r.warnings).toEqual([]);
    expect(r.copied.map((f) => f.name)).toEqual([...RUNTIME_FILES]);
    for (const f of r.copied) expect(f.bytes).toBeGreaterThan(1000);
    expect(fs.statSync(path.join(out, 'pyodide.asm.wasm')).size).toBeGreaterThan(5_000_000);
    expect(fs.readFileSync(path.join(out, 'NOTICE.txt'), 'utf8')).toMatch(/MPL-2\.0/);
    expect(fs.readdirSync(out).sort()).toEqual([...RUNTIME_FILES, 'NOTICE.txt'].sort());
  });

  it('memperingatkan bila versi paket berbeda dari yang dipatok', () => {
    const r = selfhost({ out: path.join(tmp(), 'p'), expectVersion: '0.0.1' });
    expect(r.warnings).toEqual([expect.stringContaining('berbeda dari siteConfig.pyodideVersion (0.0.1)')]);
  });

  it('gagal dengan pesan jelas bila paket tidak ada atau berkasnya kurang', () => {
    const empty = tmp();
    expect(() => selfhost({ out: path.join(tmp(), 'p'), pkgDir: empty })).toThrow(/npm ci/);
    const partial = tmp();
    fs.writeFileSync(path.join(partial, 'package.json'), '{"version":"1.0.0"}');
    fs.writeFileSync(path.join(partial, 'pyodide.js'), 'x');
    expect(() => selfhost({ out: path.join(tmp(), 'p'), pkgDir: partial })).toThrow(/pyodide\.asm\.wasm.*python_stdlib\.zip.*pyodide-lock\.json/);
  });
});
