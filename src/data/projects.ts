import type { Project } from './types';

/**
 * Proyek manual (di luar repo GitHub), mis. proyek privat atau demo. Kosong secara default.
 * Contoh bentuk isi: { id: 'demo-1', title: '...', description: { id: '...', en: '...' }, url: 'https://...',
 *   language: 'Python', topics: [], stars: 0, forks: 0, pushedAt: null, pinned: true, origin: 'manual' }
 */
export const manualProjects: readonly Project[] = [];

/** Kartu contoh. Hanya tampil bila belum ada repo publik DAN siteConfig.showSamples bernilai true. */
export const sampleProjects: readonly Project[] = [1, 2, 3, 4].map((n) => ({
  id: `sample-${n}`,
  title: `Proyek contoh ${n}`,
  description: {
    id: [
      'Tempat repo unggulan pertamamu. Judul, deskripsi, bahasa, dan bintang diambil dari GitHub.',
      'Repo yang kamu pin tampil lebih dulu, sisanya diurutkan dari aktivitas terbaru.',
      'Kartu ini membuka rincian proyek, lalu tombol menuju repo aslinya.',
      'Jika belum ada repo publik, slot ini diganti kartu contoh seperti ini.',
    ][n - 1] as string,
    en: [
      'The slot for your first featured repo. Title, description, language and stars come from GitHub.',
      'Pinned repos show first; the rest are sorted by recent activity.',
      'This card opens project details, then a button to the real repo.',
      'With no public repo yet, this slot shows a sample card like this one.',
    ][n - 1] as string,
  },
  url: null,
  language: 'Python',
  topics: n % 2 ? ['machine-learning', 'python'] : ['python', 'tools'],
  stars: 0,
  forks: 0,
  pushedAt: null,
  pinned: false,
  origin: 'sample' as const,
  sample: true,
}));
