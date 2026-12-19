import { describe, expect, it } from 'vitest';
import { computeProgress, scrollTargetFor } from './progress';

const vh = 800;
const even = (n: number) => Array.from({ length: n }, (_, i) => ({ top: i * vh, height: vh }));

describe('computeProgress', () => {
  it('seksi setinggi layar: s mengikuti pusat seksi', () => {
    const b = even(9);
    expect(computeProgress(b, 0, vh)).toBe(0);
    expect(computeProgress(b, 800, vh)).toBeCloseTo(1, 6);
    expect(computeProgress(b, 400, vh)).toBeCloseTo(0.5, 6);
    expect(computeProgress(b, 2400 + 200, vh)).toBeCloseTo(3.25, 6);
  });
  it('bernilai di antara 0 dan jumlah seksi - 1', () => {
    const b = even(9);
    expect(computeProgress(b, -300, vh)).toBe(0);
    expect(computeProgress(b, 999999, vh)).toBe(8);
    expect(computeProgress(b, 6400, vh, 7200)).toBe(8);
  });
  it('seksi tinggi punya dataran: s tetap bulat selama layar berada di dalamnya', () => {
    const b = [
      { top: 0, height: 800 },
      { top: 800, height: 2000 },
      { top: 2800, height: 800 },
    ];
    expect(computeProgress(b, 800, vh)).toBeCloseTo(1, 6); // atas seksi tinggi
    expect(computeProgress(b, 1500, vh)).toBe(1);
    expect(computeProgress(b, 2000, vh)).toBe(1); // bawah seksi tinggi
    const mid = computeProgress(b, 2400, vh);
    expect(mid).toBeGreaterThan(1);
    expect(mid).toBeLessThan(2);
    expect(computeProgress(b, 2800, vh)).toBeCloseTo(2, 6);
  });
  it('monoton naik terhadap scroll', () => {
    const b = [
      { top: 0, height: 900 },
      { top: 900, height: 1700 },
      { top: 2600, height: 700 },
      { top: 3300, height: 1000 },
    ];
    let prev = -1;
    for (let y = 0; y <= 3700; y += 25) {
      const s = computeProgress(b, y, vh);
      expect(s).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = s;
    }
  });
  it('scrollTargetFor menaruh seksi pendek di tengah dan seksi tinggi di atas', () => {
    expect(scrollTargetFor({ top: 1600, height: 800 }, vh)).toBe(1600);
    expect(scrollTargetFor({ top: 1600, height: 500 }, vh)).toBe(1450);
    expect(scrollTargetFor({ top: 800, height: 2000 }, vh)).toBe(800);
    expect(scrollTargetFor({ top: 0, height: 100 }, vh)).toBe(0);
  });
});
