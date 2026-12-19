import { describe, expect, it } from 'vitest';
import { GLYPH_SET, scrambleFrame } from './scramble';

describe('scrambleFrame', () => {
  const text = 'Chen Cai Lian';
  it('selesai tepat sama dengan target', () => {
    expect(scrambleFrame(text, 1)).toBe(text);
    expect(scrambleFrame(text, 2)).toBe(text);
    expect(scrambleFrame('', 0.3)).toBe('');
  });
  it('panjang selalu sama dan spasi dipertahankan', () => {
    for (const p of [0, 0.2, 0.5, 0.9]) {
      const f = scrambleFrame(text, p, 3, 4);
      expect(f).toHaveLength(text.length);
      [...text].forEach((c, i) => c === ' ' && expect(f[i]).toBe(' '));
    }
  });
  it('huruf menetap dari kiri ke kanan seiring progres', () => {
    const f = scrambleFrame(text, 0.5, 1, 0);
    const settled = Math.floor(0.5 * text.length);
    expect(f.slice(0, settled)).toBe(text.slice(0, settled));
  });
  it('sisa berupa glyph dari himpunan dan stabil untuk tik yang sama, berubah antar tik', () => {
    const a = scrambleFrame(text, 0.1, 7, 1);
    expect(a).toBe(scrambleFrame(text, 0.1, 7, 1));
    expect(a).not.toBe(scrambleFrame(text, 0.1, 7, 2));
    const settled = Math.floor(0.1 * text.length);
    for (const c of a.slice(settled, settled + 7)) expect(c === ' ' || GLYPH_SET.includes(c)).toBe(true);
  });
  it('progres 0 tidak menampilkan satu pun huruf asli kecuali spasi', () => {
    const f = scrambleFrame('Hello', 0, 1, 0);
    expect(f).toHaveLength(5);
    for (const c of f) expect('Hello'.includes(c)).toBe(false);
  });
});
