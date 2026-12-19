import { describe, expect, it } from 'vitest';
import { panelAlpha, ropePoint, sectionReveal, wordState } from './laser';

describe('sectionReveal', () => {
  it('penuh dekat seksi, nol jauh, naik monoton', () => {
    expect(sectionReveal(2, 2)).toBe(1);
    expect(sectionReveal(2, 2.25)).toBe(1);
    expect(sectionReveal(2, 2.75)).toBe(0);
    expect(sectionReveal(2, 1.2)).toBe(0);
    expect(sectionReveal(2, 1.5)).toBeCloseTo(0.5, 6);
    let prev = -1;
    for (let s = 1; s <= 2; s += 0.05) {
      const r = sectionReveal(2, s);
      expect(r).toBeGreaterThanOrEqual(prev);
      prev = r;
    }
  });
  it('simetris untuk masuk dari atas atau bawah', () => {
    expect(sectionReveal(3, 2.6)).toBeCloseTo(sectionReveal(3, 3.4), 9);
  });
});

describe('panelAlpha', () => {
  it('1 di seksinya, 0 saat jauh, panel tetap terlihat selama kata mulai muncul', () => {
    expect(panelAlpha(4, 4)).toBe(1);
    expect(panelAlpha(4, 4.5)).toBe(1);
    expect(panelAlpha(4, 4.9)).toBe(0);
    expect(panelAlpha(4, 3.4)).toBeGreaterThan(0.9);
  });
});

describe('wordState', () => {
  it('menghitung kata yang tampil dan kepala laser', () => {
    expect(wordState(0, 10)).toEqual({ shown: 0, head: 0 });
    expect(wordState(0.5, 10)).toEqual({ shown: 5, head: 4 });
    expect(wordState(0.99, 10)).toEqual({ shown: 9, head: 8 });
    expect(wordState(1, 10)).toEqual({ shown: 10, head: 9 });
    expect(wordState(1, 0)).toEqual({ shown: 0, head: 0 });
  });
  it('shown tidak pernah turun saat reveal naik', () => {
    let prev = 0;
    for (let r = 0; r <= 1.0001; r += 0.01) {
      const { shown } = wordState(r, 23);
      expect(shown).toBeGreaterThanOrEqual(prev);
      prev = shown;
    }
  });
});

describe('ropePoint', () => {
  const a = { x: 0, y: 0 };
  const b = { x: 300, y: 100 };
  it('berawal di sumber dan berakhir tepat di target', () => {
    expect(ropePoint(a, b, 0, 1.3, 4)).toEqual({ x: 0, y: 0 });
    const end = ropePoint(a, b, 1, 1.3, 4);
    expect(end.x).toBeCloseTo(300, 6);
    expect(end.y).toBeCloseTo(100, 6);
  });
  it('amplitudo 0 menghasilkan kurva yang tidak bergantung waktu', () => {
    expect(ropePoint(a, b, 0.4, 0, 0)).toEqual(ropePoint(a, b, 0.4, 9, 0));
  });
});
