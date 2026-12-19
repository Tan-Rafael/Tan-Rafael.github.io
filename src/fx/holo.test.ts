import { describe, expect, it } from 'vitest';
import { FIGURES } from './figures';
import { holoPhase } from './holo';

describe('figures', () => {
  it('ada sembilan rasi dengan indeks sisi yang valid dan titik terjangkau', () => {
    expect(FIGURES).toHaveLength(9);
    for (const f of FIGURES) {
      expect(f.points.length).toBeGreaterThan(5);
      expect(f.edges.length).toBeGreaterThan(5);
      const used = new Set<number>();
      for (const [a, b] of f.edges) {
        expect(a).toBeGreaterThanOrEqual(0);
        expect(b).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThan(f.points.length);
        expect(b).toBeLessThan(f.points.length);
        expect(a).not.toBe(b);
        used.add(a);
        used.add(b);
      }
      expect(used.size, f.id).toBe(f.points.length);
      for (const m of f.major) expect(m).toBeLessThan(f.points.length);
      for (const p of f.points) for (const v of p) expect(Math.abs(v)).toBeLessThanOrEqual(1.2);
    }
  });
  it('id unik', () => {
    expect(new Set(FIGURES.map((f) => f.id)).size).toBe(FIGURES.length);
  });
});

describe('holoPhase', () => {
  it('tidak terlihat jauh dari dimensinya, penuh di dimensinya, lalu memudar setelahnya', () => {
    expect(holoPhase(3, 0).vis).toBe(0);
    expect(holoPhase(3, 3).vis).toBeGreaterThan(0.99);
    expect(holoPhase(3, 3).draw).toBe(1);
    expect(holoPhase(3, 4.2).vis).toBe(0);
    expect(holoPhase(3, 3.6).vis).toBeLessThan(holoPhase(3, 3.1).vis);
  });
  it('gambar bertambah monoton saat mendekat', () => {
    let prev = -1;
    for (let s = 1.9; s <= 3; s += 0.05) {
      const d = holoPhase(3, s).draw;
      expect(d).toBeGreaterThanOrEqual(prev);
      prev = d;
    }
    expect(holoPhase(3, 2.0).draw).toBe(0);
  });
});
