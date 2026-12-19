/** Teks "ditulis ulang": karakter menetap dari kiri ke kanan, sisanya berupa glyph acak di sekitar kepala penulis. */
const GLYPHS = '01<>/\\{}[]#$%&*+=?~^|:;';

/** Pseudo-acak deterministik per (seed, indeks, tik) supaya bisa diuji dan tidak berkedip tiap frame render. */
function hash(a: number, b: number, c: number): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function scrambleFrame(target: string, progress: number, seed = 1, tick = 0, tail = 7): string {
  const n = target.length;
  if (progress >= 1 || n === 0) return target;
  const settled = Math.floor(Math.max(0, progress) * n);
  let out = '';
  for (let i = 0; i < n; i++) {
    const ch = target.charAt(i);
    if (i < settled || /\s/.test(ch)) out += ch;
    else if (i < settled + tail) out += GLYPHS.charAt(Math.floor(hash(seed, i, tick) * GLYPHS.length));
    else out += ' ';
  }
  return out;
}

export const GLYPH_SET = GLYPHS;
