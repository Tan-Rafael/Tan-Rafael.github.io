/** Halaman uji khusus pengembangan: merender scene saja agar bisa diperiksa tanpa UI. Tidak ikut build produksi. */
import '@fontsource-variable/martian-mono/wght.css';
import { createScene, type SceneData, type SceneSettings } from './scene';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => {
  const v = Number(q.get(k));
  return q.has(k) && Number.isFinite(v) ? v : d;
};
const state = { s: num('s', 0) };
const canvas = document.getElementById('c') as HTMLCanvasElement;

const activity = Array.from({ length: 84 }, (_, i) => {
  const wk = Math.floor(i / 7);
  const v = (Math.sin(i * 1.7) + Math.cos(i * 0.37 + wk)) / 4 + 0.5;
  return Math.max(0, Math.min(1, v * (0.4 + wk / 14)));
});
const data: SceneData = {
  cassettes: [
    { id: 'sample-1', title: 'neural-notes', sub: 'Python / contoh' },
    { id: 'sample-2', title: 'vision-lab', sub: 'Python / contoh' },
    { id: 'sample-3', title: 'tiny-agent', sub: 'Python / contoh' },
    { id: 'sample-4', title: 'data-garden', sub: 'Python / contoh' },
  ],
  activity,
  roadmap: ['done', 'done', 'now', 'next', 'later', 'later'],
  captions: [],
  coreLabel: 'AI Engineer',
  language: 'Python',
};
const settings: SceneSettings = {
  motion: q.get('motion') !== '0',
  intensity: num('i', 0.8),
  autoRotate: false,
  quality: (['auto', 'high', 'low'].includes(q.get('quality') ?? '') ? q.get('quality') : 'high') as SceneSettings['quality'],
  theme: q.get('theme') === 'light' ? 'light' : 'dark',
  lang: 'en',
};
const api = createScene({ canvas, getProgress: () => state.s, settings, data, onContextLost: () => console.error('context lost') });
(window as unknown as { __lab: unknown }).__lab = {
  api,
  set(s: number) {
    state.s = s;
    api.invalidate();
  },
};
