import { describe, expect, it } from 'vitest';
import { sampleProjects } from '../data/projects';
import { SECTION_IDS } from '../data/sections';
import { listCommands, matchCommands, parseCommand, scoreItem } from './commands';

describe('parseCommand', () => {
  it('mengenali navigasi dengan nama seksi, alias, dan awalan go', () => {
    expect(parseCommand('go about')).toEqual({ type: 'go', section: 'about' });
    expect(parseCommand('  GO   Projects ')).toEqual({ type: 'go', section: 'projects' });
    expect(parseCommand('kontak')).toEqual({ type: 'go', section: 'contact' });
    expect(parseCommand('#github')).toBeNull(); // '#' bukan awalan yang diizinkan
    expect(parseCommand('go nowhere')).toBeNull();
  });
  it('tema, bahasa, gerak dalam dua bahasa', () => {
    expect(parseCommand('theme light')).toEqual({ type: 'theme', value: 'light' });
    expect(parseCommand('tema gelap')).toEqual({ type: 'theme', value: 'dark' });
    expect(parseCommand('lang en')).toEqual({ type: 'lang', value: 'en' });
    expect(parseCommand('bahasa indonesia')).toEqual({ type: 'lang', value: 'id' });
    expect(parseCommand('motion off')).toEqual({ type: 'motion', value: 'off' });
    expect(parseCommand('gerak hidup')).toEqual({ type: 'motion', value: 'on' });
    expect(parseCommand('theme pink')).toBeNull();
  });
  it('perintah tanpa argumen dan open', () => {
    for (const [txt, type] of [['peek', 'peek'], ['reset', 'reset'], ['print', 'print'], ['snake', 'snake'], ['python', 'python'], ['github', 'github'], ['help', 'help']] as const)
      expect(parseCommand(txt)).toEqual({ type });
    expect(parseCommand('open neural notes')).toEqual({ type: 'open', project: 'neural notes' });
    expect(parseCommand('open')).toBeNull();
    expect(parseCommand('')).toBeNull();
    expect(parseCommand('xyzzy')).toBeNull();
  });
});

describe('listCommands dan matchCommands', () => {
  const items = listCommands('en', sampleProjects);
  it('id unik dan semua seksi punya perintah go', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    for (const s of SECTION_IDS) expect(items.some((i) => i.id === `go:${s}`)).toBe(true);
  });
  it('label mengikuti bahasa aktif', () => {
    expect(listCommands('id', []).find((i) => i.id === 'go:about')?.label).toBe('Pergi ke Tentang');
    expect(items.find((i) => i.id === 'go:about')?.label).toBe('Go to About');
  });
  it('kueri kosong mengembalikan semua dengan urutan asli', () => {
    expect(matchCommands(items, '')).toHaveLength(items.length);
    expect(matchCommands(items, '')[0]?.id).toBe('go:hero');
  });
  it('kata kunci dua bahasa dan awal kata diprioritaskan', () => {
    expect(matchCommands(items, 'gelap')[0]?.id).toBe('theme:dark');
    expect(matchCommands(items, 'terang')[0]?.id).toBe('theme:light');
    expect(matchCommands(items, 'snake')[0]?.id).toBe('snake');
    expect(matchCommands(items, 'zzzz')).toHaveLength(0);
  });
  it('semua kata kueri harus cocok', () => {
    const r = matchCommands(items, 'theme dark');
    expect(r[0]?.id).toBe('theme:dark');
    expect(r.every((i) => scoreItem(i, 'theme dark') !== null)).toBe(true);
  });
  it('proyek tampil sebagai perintah open', () => {
    expect(matchCommands(items, 'proyek contoh 2')[0]?.action).toEqual({ type: 'open', project: 'proyek-contoh-2' });
  });
});
