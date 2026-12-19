import type { Skill } from './types';

/** Hanya Python yang sudah dikonfirmasi. Sisanya contoh (sample) sampai Chen mengirim daftarnya. */
export const skills: readonly Skill[] = [
  { name: 'Python', group: 'language' },
  { name: 'NumPy', group: 'data', sample: true },
  { name: 'Pandas', group: 'data', sample: true },
  { name: 'scikit-learn', group: 'ml', sample: true },
  { name: 'PyTorch', group: 'ml', sample: true },
  { name: 'Git', group: 'tools', sample: true },
];
