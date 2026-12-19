/**
 * Pengaturan situs. File ini murni konstanta (tanpa API browser) supaya bisa dipakai juga oleh
 * vite.config.ts dan skrip Node. Ubah nilai di sini, bukan di komponen.
 */
export const siteConfig = {
  /** Username GitHub (dipakai untuk API, tautan, dan README profil). */
  handle: 'Tan-Rafael',
  name: 'Chen Cai Lian',
  githubUrl: 'https://github.com/Tan-Rafael',
  apiBase: 'https://api.github.com',

  /**
   * true  : bagian yang datanya belum diisi menampilkan isi contoh dengan label "contoh".
   * false : isi contoh disembunyikan; bagian tanpa data menampilkan keadaan kosong yang jujur.
   * Setelah semua data asli terisi, ubah ke false.
   */
  showSamples: true,

  /** Nama repo yang selalu tampil lebih dulu di bagian Proyek (urutan dipertahankan). */
  pinnedRepos: [] as string[],
  /** Repo yang tidak ditampilkan (mis. repo profil). Huruf besar-kecil diabaikan. */
  hiddenRepos: ['Tan-Rafael', 'Tan-Rafael.github.io'] as string[],

  /** Playground Python. Kosongkan pyodideBaseUrl untuk memakai CDN jsDelivr; isi bila di-host sendiri. */
  pyodideVersion: '0.29.5',
  pyodideBaseUrl: '',

  /** Waktu cache dan batas umur data GitHub. */
  github: {
    cacheTtlMs: 30 * 60 * 1000,
    snapshotMaxAgeMs: 48 * 60 * 60 * 1000,
    refreshAfterMs: 6 * 60 * 60 * 1000,
    maxRepoPages: 2,
  },

  seo: {
    title: 'Chen Cai Lian | Portfolio 3D',
    description:
      'Portfolio 3D interaktif Chen Cai Lian (@Tan-Rafael): Python, menuju AI Engineer. / Interactive 3D portfolio: Python, on the path to AI Engineer.',
    keywords: ['Chen Cai Lian', 'Tan-Rafael', 'Python', 'AI Engineer', 'portfolio 3D', 'Three.js'],
  },
} as const;

export type SiteConfig = typeof siteConfig;
