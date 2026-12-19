import { describe, expect, it } from 'vitest';
import { formatHash, parseHash } from './hash';

describe('hash', () => {
  it('mengurai seksi dan sub-bagian', () => {
    expect(parseHash('#about')).toEqual({ section: 'about', sub: null });
    expect(parseHash('#/Projects/neural%20notes')).toEqual({ section: 'projects', sub: 'neural notes' });
    expect(parseHash('#arcade/python')).toEqual({ section: 'arcade', sub: 'python' });
  });
  it('menolak yang tidak dikenal', () => {
    expect(parseHash('')).toBeNull();
    expect(parseHash('#nope')).toBeNull();
    expect(parseHash('#comment-1')).toBeNull();
  });
  it('format dan urai saling berbalik', () => {
    const h = formatHash('projects', 'a b/c');
    expect(parseHash(h)).toEqual({ section: 'projects', sub: 'a b/c' });
    expect(formatHash('hero')).toBe('#hero');
  });
});
