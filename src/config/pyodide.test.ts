import { describe, expect, it } from 'vitest';
import { resolvePyodideBase } from './pyodide';

const V = '0.29.5';

describe('resolvePyodideBase', () => {
  it('kosong: CDN jsDelivr dengan versi yang dipatok', () => {
    expect(resolvePyodideBase('', '/', V)).toBe('https://cdn.jsdelivr.net/pyodide/v0.29.5/full/');
    expect(resolvePyodideBase(undefined, '/portfolio/', V)).toBe('https://cdn.jsdelivr.net/pyodide/v0.29.5/full/');
    expect(resolvePyodideBase('   ', '/', V)).toBe('https://cdn.jsdelivr.net/pyodide/v0.29.5/full/');
  });

  it('path relatif mengikuti base situs (akar domain dan sub-path)', () => {
    expect(resolvePyodideBase('pyodide/', '/', V)).toBe('/pyodide/');
    expect(resolvePyodideBase('pyodide/', '/portfolio/', V)).toBe('/portfolio/pyodide/');
    expect(resolvePyodideBase('./pyodide', '/portfolio/', V)).toBe('/portfolio/pyodide/');
    expect(resolvePyodideBase('vendor/py', 'portfolio', V)).toBe('/portfolio/vendor/py/');
  });

  it('path berawalan "/" dan URL absolut dipakai apa adanya, hanya ditambah garis miring akhir', () => {
    expect(resolvePyodideBase('/static/py', '/portfolio/', V)).toBe('/static/py/');
    expect(resolvePyodideBase('https://cdn.example.com/py', '/', V)).toBe('https://cdn.example.com/py/');
    expect(resolvePyodideBase('//cdn.example.com/py/', '/', V)).toBe('//cdn.example.com/py/');
    expect(resolvePyodideBase('  HTTP://localhost:9000/py/  ', '/x/', V)).toBe('HTTP://localhost:9000/py/');
  });
});
