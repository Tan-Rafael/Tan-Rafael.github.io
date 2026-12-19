import type { RoadmapItem } from './types';

/** Urutan belajar dan statusnya adalah contoh sampai Chen menentukannya sendiri. */
export const roadmap: readonly RoadmapItem[] = [
  { title: { id: 'Python yang kuat', en: 'Solid Python' }, status: 'now', sample: true },
  { title: { id: 'Data dengan NumPy dan Pandas', en: 'Data with NumPy and Pandas' }, status: 'next', sample: true },
  { title: { id: 'Machine learning dasar', en: 'Machine learning basics' }, status: 'next', sample: true },
  { title: { id: 'Deep learning', en: 'Deep learning' }, status: 'later', sample: true },
  { title: { id: 'Aplikasi LLM dan deployment', en: 'LLM apps and deployment' }, status: 'later', sample: true },
];
