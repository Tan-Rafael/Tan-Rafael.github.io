import { describe, expect, it } from 'vitest';
import { en, id } from './dict';
import { formatAgo, formatNumber, pick, t } from './index';

describe('kamus', () => {
  it('kedua bahasa punya kunci yang sama dan tidak ada nilai kosong', () => {
    expect(Object.keys(id).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(id)) expect(v.trim(), `id.${k}`).not.toBe('');
    for (const [k, v] of Object.entries(en)) expect(v.trim(), `en.${k}`).not.toBe('');
  });
  it('parameter {x} identik di kedua bahasa', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    for (const k of Object.keys(en) as Array<keyof typeof en>) expect(vars(id[k]), k).toBe(vars(en[k]));
  });
  it('tidak memakai emoji atau tanda pisah em dash dalam teks UI', () => {
    const bad = /[\u{1F300}-\u{1FAFF}—]/u;
    for (const [k, v] of [...Object.entries(en), ...Object.entries(id)]) expect(bad.test(v), k).toBe(false);
  });
});

describe('t dan pembantu', () => {
  it('mengganti parameter dan mempertahankan yang tidak diberikan', () => {
    expect(t('en', 'projects.count', { n: 2, total: 5 })).toBe('2 of 5 projects');
    expect(t('id', 'projects.count', { n: 2 })).toBe('2 dari {total} proyek');
  });
  it('pick memilih bahasa atau string polos', () => {
    expect(pick('id', { id: 'a', en: 'b' })).toBe('a');
    expect(pick('en', 'x')).toBe('x');
    expect(pick('en', null)).toBe('');
  });
  it('format angka dan waktu relatif mengikuti bahasa', () => {
    expect(formatNumber('en', 12345)).toBe('12,345');
    expect(formatNumber('id', 12345)).toBe('12.345');
    expect(formatAgo('en', 3 * 3600 * 1000)).toMatch(/3 hours ago/);
  });
});
