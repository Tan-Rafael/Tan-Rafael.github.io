import { normalizeBase, withBase } from './base';

/**
 * Alamat dasar runtime Pyodide untuk playground Python.
 *  - kosong: CDN jsDelivr untuk versi yang dipatok (nol berkas tambahan di situs)
 *  - URL absolut (https://...) atau path berawalan "/": dipakai apa adanya
 *  - path relatif (mis. "pyodide/"): relatif terhadap base situs, jadi benar di akar domain maupun sub-path GitHub Pages
 * Selalu diakhiri "/".
 */
export function resolvePyodideBase(custom: string | undefined | null, siteBase: string, version: string): string {
  const c = (custom ?? '').trim();
  let raw: string;
  if (!c) raw = `https://cdn.jsdelivr.net/pyodide/v${version}/full/`;
  else if (/^(https?:)?\/\//i.test(c) || c.startsWith('/')) raw = c;
  else raw = withBase(c.replace(/^(\.\/)+/, ''), normalizeBase(siteBase));
  return raw.endsWith('/') ? raw : `${raw}/`;
}
