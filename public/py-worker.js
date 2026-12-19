/* Worker klasik untuk Pyodide. Berjalan terpisah dari halaman sehingga UI tidak membeku dan bisa dihentikan dengan terminate().
 * Protokol  halaman -> worker: {type:'init', base} | {type:'run', code}
 *           worker -> halaman: {type:'ready'} | {type:'out', text} | {type:'trunc'} | {type:'done', ms, failed} | {type:'error', message}
 */
'use strict';
let py = null;
let outLen = 0;
let truncated = false;
const MAX_OUT = 20000;
const send = (m) => self.postMessage(m);
const msg = (e) => String((e && e.message) || e);

function emit(text) {
  if (truncated) return;
  outLen += String(text).length + 1;
  if (outLen > MAX_OUT) {
    truncated = true;
    send({ type: 'trunc' });
    return;
  }
  send({ type: 'out', text: String(text) });
}

self.onmessage = async (e) => {
  const m = e.data || {};
  try {
    if (m.type === 'init') {
      importScripts(m.base + 'pyodide.js');
      py = await self.loadPyodide({ indexURL: m.base, stdout: emit, stderr: emit });
      send({ type: 'ready' });
    } else if (m.type === 'run') {
      if (!py) throw new Error('Python belum siap');
      outLen = 0;
      truncated = false;
      const t0 = performance.now();
      let failed = false;
      try {
        try {
          await py.loadPackagesFromImports(m.code);
        } catch {
          /* paket gagal dimuat: biarkan import melaporkan kesalahannya sendiri */
        }
        await py.runPythonAsync(m.code);
      } catch (err) {
        failed = true;
        emit(msg(err));
      }
      send({ type: 'done', ms: Math.round(performance.now() - t0), failed });
    }
  } catch (err) {
    send({ type: 'error', message: msg(err) });
  }
};
