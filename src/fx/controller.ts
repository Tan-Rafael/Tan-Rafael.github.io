/**
 * Pengendali efek halaman. Satu loop rAF yang menyelaraskan: progres scroll yang dihaluskan, hologram rasi,
 * pengungkapan kata demi kata, tulis-ulang judul, tali laser, dan transparansi panel.
 * Kontrak DOM (dirender React, dimutasi hanya oleh pengendali ini):
 *   section[data-k]                        -> variabel CSS --pa (opasitas panel)
 *   [data-reveal][data-k][data-side] .rw   -> kelas .on (tampil) dan .hot (kata yang sedang ditulis)
 *   [data-scramble][data-k][data-text] .scr__live -> isi teks bingkai animasi
 */
import type { Lang } from '../data/types';
import type { SceneApi } from '../scene';
import { MOBILE_BP } from '../config/layout';
import { drawHolo, HOLO_DARK, HOLO_LIGHT, type HoloFrame } from './holo';
import { drawLaser, panelAlpha, sectionReveal, wordState, type Pt } from './laser';
import { scrambleFrame } from './scramble';

export interface FxSettings {
  motion: boolean;
  /** Amplitudo gerak 0..1. */
  mo: number;
  theme: 'dark' | 'light';
  lang: Lang;
  captions: readonly string[];
  peek: boolean;
}

export interface FxOptions {
  holo: HTMLCanvasElement;
  laser: HTMLCanvasElement;
  getProgress(): number;
  getScene(): SceneApi | null;
  getSettings(): FxSettings;
  onSection?(k: number): void;
}

export interface FxController {
  rescan(): void;
  /** Ulangi tulis-ulang judul dan pengungkapan kata (mis. setelah ganti bahasa). */
  bump(): void;
  resize(): void;
  progress(): number;
  dispose(): void;
}

interface Block {
  k: number;
  el: HTMLElement;
  words: HTMLElement[];
  side: 'left' | 'right';
  shown: number;
  head: number;
  strength: number;
}
interface Scr {
  k: number;
  live: HTMLElement;
  text: string;
  last: string;
  seed: number;
}
interface Sec {
  k: number;
  el: HTMLElement;
  pa: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export function createFxController(opts: FxOptions): FxController {
  const hg = opts.holo.getContext('2d');
  const lg = opts.laser.getContext('2d');
  let blocks: Block[] = [];
  let scrs: Scr[] = [];
  let secs: Sec[] = [];
  let w = window.innerWidth;
  let h = window.innerHeight;
  let dpr = 1;
  let s = clamp01(0) * 0 + opts.getProgress();
  let time = 0;
  let intro = 0;
  let boot = 0;
  let last = performance.now();
  let raf = 0;
  let dirty = true;
  let lastS = -1;
  let lastK = -1;
  let disposed = false;
  const root = document.documentElement;

  function resize(): void {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [opts.holo, opts.laser]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    dirty = true;
  }

  function rescan(): void {
    blocks = [...document.querySelectorAll<HTMLElement>('[data-reveal]')].map((el) => ({
      k: Number(el.dataset.k ?? 0),
      el,
      words: [...el.querySelectorAll<HTMLElement>('.rw')],
      side: el.dataset.side === 'right' ? 'right' : 'left',
      shown: -1,
      head: -1,
      strength: 0,
    }));
    scrs = [...document.querySelectorAll<HTMLElement>('[data-scramble]')].flatMap((el, i) => {
      const live = el.querySelector<HTMLElement>('.scr__live');
      return live ? [{ k: Number(el.dataset.k ?? 0), live, text: el.dataset.text ?? '', last: '\u0000', seed: i + 1 }] : [];
    });
    secs = [...document.querySelectorAll<HTMLElement>('section[data-k]')].map((el) => ({ k: Number(el.dataset.k ?? 0), el, pa: -1 }));
    dirty = true;
  }

  function applyWords(b: Block, reveal: number, hot: boolean): void {
    const { shown, head } = wordState(reveal, b.words.length);
    if (shown !== b.shown) {
      const from = Math.max(0, Math.min(b.shown, shown));
      const to = Math.max(b.shown, shown);
      for (let i = b.shown < 0 ? 0 : from; i < (b.shown < 0 ? b.words.length : to); i++) b.words[i]?.classList.toggle('on', i < shown);
      b.shown = shown;
    }
    const nextHead = hot ? head : -1;
    if (nextHead !== b.head) {
      if (b.head >= 0) b.words[b.head]?.classList.remove('hot');
      if (nextHead >= 0) b.words[nextHead]?.classList.add('hot');
      b.head = nextHead;
    }
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (document.hidden || disposed) {
      last = now;
      return;
    }
    const raw = Math.max(0, (now - last) / 1000);
    last = now;
    const st = opts.getSettings();
    const target = opts.getProgress();
    if (st.motion) {
      time += Math.min(0.1, raw);
      s += (target - s) * (1 - Math.exp(-Math.min(0.25, raw) * 5.5));
      if (Math.abs(s - target) < 0.0005) s = target;
      intro = Math.min(1, intro + raw / 1.8);
      boot = Math.min(1, boot + raw / 0.9);
    } else {
      s = target;
      intro = 1;
      boot = 1;
    }
    if (!st.motion && !dirty && Math.abs(s - lastS) < 1e-4) return;
    lastS = s;

    root.style.setProperty('--s', s.toFixed(3));
    root.style.setProperty('--p', (s / 8).toFixed(4));
    const kn = Math.max(0, Math.min(8, Math.round(s)));
    if (kn !== lastK) {
      lastK = kn;
      opts.onSection?.(kn);
    }

    for (const sec of secs) {
      const pa = Math.round(panelAlpha(sec.k, s) * 100) / 100;
      if (pa !== sec.pa) {
        sec.pa = pa;
        sec.el.style.setProperty('--pa', String(pa));
      }
    }

    const mobile = w < MOBILE_BP;
    const pal = st.theme === 'light' ? HOLO_LIGHT : HOLO_DARK;

    /* hologram rasi */
    if (hg) {
      const fr: HoloFrame = { w, h, dpr, s, time, mo: st.motion ? st.mo : 0, mobile, pal, captions: st.captions, side: (k) => (k % 2 === 0 ? 1 : -1) };
      drawHolo(hg, fr);
    }

    /* judul yang ditulis ulang */
    const tick = Math.floor(time * 24);
    for (const sc of scrs) {
      const r = st.motion ? Math.min(sectionReveal(sc.k, s), intro) : 1;
      const p = Math.min(clamp01(r * 1.25), boot);
      const text = p >= 1 ? sc.text : scrambleFrame(sc.text, p, sc.seed, tick);
      if (text !== sc.last) {
        sc.last = text;
        sc.live.textContent = text;
      }
    }

    /* kata demi kata dan tali laser */
    if (lg) {
      lg.setTransform(dpr, 0, 0, dpr, 0, 0);
      lg.clearRect(0, 0, w, h);
    }
    const scene = opts.getScene();
    for (const b of blocks) {
      const r = st.motion ? Math.min(sectionReveal(b.k, s), intro) : 1;
      const active = st.motion && !st.peek && r > 0.01 && r < 0.995;
      applyWords(b, r, active);
      b.strength += ((active ? 1 : 0) - b.strength) * (1 - Math.exp(-Math.min(0.25, raw) * (active ? 10 : 6)));
      if (!lg || b.strength < 0.01 || b.words.length === 0) continue;
      const word = b.words[Math.max(0, b.head >= 0 ? b.head : Math.max(0, wordState(r, b.words.length).head))];
      if (!word) continue;
      const rect = word.getBoundingClientRect();
      const to: Pt = { x: b.side === 'left' ? rect.right : rect.left, y: rect.top + rect.height * 0.55 };
      const anchor = scene?.getAnchor(b.k);
      const from: Pt = anchor && anchor.visible ? { x: anchor.x, y: anchor.y } : { x: w * (b.side === 'left' ? 0.78 : 0.22), y: h * 0.46 };
      drawLaser(lg, { w, h, dpr, time, mo: st.mo, from, to, strength: b.strength, pal });
    }
    dirty = false;
  }

  const onResize = () => resize();
  window.addEventListener('resize', onResize);
  resize();
  rescan();
  root.dataset.fx = 'on';
  raf = requestAnimationFrame(frame);

  return {
    rescan,
    bump() {
      intro = 0;
      boot = 0;
      for (const b of blocks) {
        b.shown = -1;
        b.head = -1;
      }
      dirty = true;
    },
    resize,
    progress: () => s,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      delete root.dataset.fx;
    },
  };
}
