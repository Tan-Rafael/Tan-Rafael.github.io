import { siteConfig } from '../config/site';
import type { ContactChannel, L10n } from './types';

/**
 * Data profil. Yang sudah dikonfirmasi Chen: nama, handle GitHub, cita-cita menjadi AI Engineer,
 * bahasa kode Python, dan tujuan profil (kolaborasi dan open-source).
 * Teks "about" adalah DRAF yang hanya memakai fakta di atas. Ganti dengan kata-katamu sendiri.
 */
export const profile = {
  name: siteConfig.name,
  handle: siteConfig.handle,
  githubUrl: siteConfig.githubUrl,
  primaryLanguage: 'Python',
  heroLine: {
    id: 'Sedang menuju AI Engineer. Menulis kode dengan Python.',
    en: 'On the path to AI Engineer. Writing code in Python.',
  } satisfies L10n,
  about: {
    id: 'Saya Chen Cai Lian. Saya menulis kode dengan Python dan sedang menuju karier sebagai AI Engineer. Profil ini tempat saya mengumpulkan proyek dan proses belajar, dan saya terbuka untuk kolaborasi serta kontribusi open-source.',
    en: "I'm Chen Cai Lian. I write code in Python and I'm working toward a career as an AI Engineer. This profile is where I collect my projects and my learning, and I'm open to collaboration and open-source contributions.",
  } satisfies L10n,
} as const;

/**
 * Saluran kontak yang boleh tampil. GitHub sudah dikonfirmasi. Tambahkan email atau LinkedIn di sini
 * hanya setelah Chen mengizinkannya tampil di situs publik.
 */
export const contactChannels: readonly ContactChannel[] = [
  {
    id: 'github',
    label: 'GitHub',
    value: `github.com/${siteConfig.handle}`,
    href: siteConfig.githubUrl,
  },
];
