// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Kontras warna dibuktikan dari token desain, bukan dari tangkapan layar: teks di atas kanvas 3D tidak bisa
 * dinilai otomatis oleh alat uji (axe menjawab "tidak pasti"), tetapi panel kita punya latar yang diketahui.
 * Ambang WCAG 2.2: teks 4,5:1 (1.4.3); batas komponen UI dan indikator fokus 3:1 (1.4.11).
 */
type RGB = [number, number, number];
type RGBA = [number, number, number, number];

const css = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8');

function declarations(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) out[m[1] as string] = (m[2] as string).trim();
  return out;
}
const darkTokens = declarations(/:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '');
const lightTokens = { ...darkTokens, ...declarations(/:root\[data-theme='light'\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? '') };

function parse(value: string): RGBA {
  const v = value.trim();
  if (v.startsWith('#')) {
    const h = v.length === 4 ? [...v.slice(1)].map((c) => c + c).join('') : v.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const m = /^rgba?\(([^)]*)\)$/.exec(v);
  if (!m) throw new Error(`Warna tidak dikenali: ${value}`);
  const p = (m[1] as string).split(',').map((x) => Number(x.trim()));
  return [p[0] as number, p[1] as number, p[2] as number, p[3] ?? 1];
}
const over = (fg: RGBA, bg: RGB, alpha = fg[3]): RGB => [0, 1, 2].map((i) => (fg[i] as number) * alpha + (bg[i] as number) * (1 - alpha)) as RGB;
const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const lum = (c: RGB) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

function theme(tokens: Record<string, string>) {
  const get = (k: string) => parse(tokens[k] as string);
  const rgb = (k: string): RGB => over(get(k), [0, 0, 0], 1);
  const bg = rgb('bg');
  const panelSolid = rgb('panel-solid');
  // Latar panel yang mungkin: warna dasar, panel solid, panel semi-transparan di atas dasar, di atas adegan yang
  // sedang berpendar (dasar dicampur 25% warna aksen), dan sel yang sedang di-hover.
  const stress = over([...rgb('ice'), 0.25], bg);
  const panel = get('panel');
  const surfaces: Record<string, RGB> = {
    bg,
    'panel-solid': panelSolid,
    'panel di atas dasar': over(panel, bg),
    'panel di atas adegan berpendar': over(panel, stress),
    hover: over(get('hover'), panelSolid),
  };
  return { get, rgb, surfaces, bg, panelSolid };
}

const THEMES = { gelap: theme(darkTokens), terang: theme(lightTokens) } as const;
const TEXT_TOKENS = ['text', 'muted', 'ice', 'amber', 'danger', 'done', 'now', 'next', 'later'];

describe('kontras token desain (WCAG 2.2 AA)', () => {
  for (const [name, t] of Object.entries(THEMES)) {
    describe(`tema ${name}`, () => {
      for (const token of TEXT_TOKENS) {
        it(`teks --${token} ≥ 4,5:1 pada semua latar yang mungkin`, () => {
          for (const [surface, color] of Object.entries(t.surfaces)) {
            const r = ratio(t.rgb(token), color);
            expect(r, `--${token} di atas ${surface}: ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
          }
        });
      }

      it('teks di atas tombol aksen (--on-ice, --on-amber) ≥ 4,5:1', () => {
        expect(ratio(t.rgb('on-ice'), t.rgb('ice'))).toBeGreaterThanOrEqual(4.5);
        expect(ratio(t.rgb('on-amber'), t.rgb('amber'))).toBeGreaterThanOrEqual(4.5);
      });

      it('indikator fokus ≥ 3:1 pada semua latar', () => {
        for (const [surface, color] of Object.entries(t.surfaces)) {
          const r = ratio(t.rgb('focus'), color);
          expect(r, `fokus di atas ${surface}: ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
        }
      });

      it('batas kontrol (--edge-strong) ≥ 3:1 terhadap permukaan di belakangnya', () => {
        const edge = t.get('edge-strong');
        for (const [surface, color] of Object.entries(t.surfaces)) {
          const r = ratio(over(edge, color), color);
          expect(r, `batas kontrol di atas ${surface}: ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
        }
      });

      it('objek permainan Snake ≥ 3:1 terhadap papan', () => {
        const board = t.rgb('game-bg');
        for (const k of ['game-snake', 'game-head', 'game-food']) {
          const r = ratio(t.rgb(k), board);
          expect(r, `--${k}: ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
        }
      });
    });
  }

  it('token yang diuji benar-benar terbaca dari berkas (bukan kosong)', () => {
    expect(Object.keys(darkTokens).length).toBeGreaterThan(30);
    expect(lightTokens['bg']).not.toBe(darkTokens['bg']);
    expect(lightTokens['edge-strong']).toContain('0.7');
  });
});
