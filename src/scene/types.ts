import type { Lang } from '../data/types';

export type Quality = 'auto' | 'high' | 'low';
export type ThemeMode = 'dark' | 'light';

export interface SceneSettings {
  /** Gerak aktif (sudah memperhitungkan prefers-reduced-motion dan pilihan pengguna). */
  motion: boolean;
  /** 0..1 */
  intensity: number;
  autoRotate: boolean;
  quality: Quality;
  theme: ThemeMode;
  lang: Lang;
}

export interface CassetteInfo {
  id: string;
  title: string;
  sub: string;
}

export interface SceneData {
  cassettes: CassetteInfo[];
  /** 12 minggu x 7 hari, nilai 0..1 (sudah dinormalisasi). */
  activity: number[] | null;
  /** Status roadmap berurutan. */
  roadmap: Array<'done' | 'now' | 'next' | 'later'>;
  /** Teks keterangan hologram per dimensi (sudah diterjemahkan). */
  captions: string[];
  /** Label di atas inti (mis. "AI Engineer"). */
  coreLabel: string;
  language: string;
}

export interface ScreenPoint {
  x: number;
  y: number;
  /** false bila titik berada di belakang kamera atau di luar layar. */
  visible: boolean;
}

export interface SceneStats {
  calls: number;
  triangles: number;
  points: number;
  lines: number;
  geometries: number;
  textures: number;
  programs: number;
  frames: number;
  /** Indeks seksi kontinu yang sedang ditampilkan (sudah dihaluskan). */
  progress: number;
  pixelRatio: number;
  tier: 'high' | 'low';
}

export interface SceneApi {
  setSettings(s: Partial<SceneSettings>): void;
  setData(d: Partial<SceneData>): void;
  resetView(): void;
  /** Titik layar (px) untuk modul dimensi k; dipakai laser. */
  getAnchor(k: number): ScreenPoint | null;
  onPick(cb: (projectId: string) => void): void;
  onFrameTime(cb: (ms: number) => void): void;
  stats(): SceneStats;
  /** Paksa satu render (mis. setelah perubahan scroll saat gerak mati). */
  invalidate(): void;
  dispose(): void;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** Mengembalikan indeks seksi kontinu (0..8) dari posisi scroll. */
  getProgress: () => number;
  settings: SceneSettings;
  data: SceneData;
  onContextLost?: () => void;
}
