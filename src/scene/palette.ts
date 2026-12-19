/** Palet scene. Gelap = Terminal Orbit (slate, amber, es). Terang = kertas dingin dengan tinta slate. */
export interface Palette {
  dark: boolean;
  bg: number;
  /** Warna latar per dimensi (0..8); di-interpolasi mengikuti scroll. */
  tints: readonly number[];
  amber: number;
  ice: number;
  /** Warna garis netral (kerangka, cincin). */
  line: number;
  ink: number;
  panelBg: string;
  codeFg: string;
  codeKw: string;
  codeStr: string;
  codeNum: string;
  codeCm: string;
  /** Pengali opasitas elemen aditif; elemen terang memakai blending normal sehingga perlu lebih pekat. */
  weight: number;
}

export const DARK: Palette = {
  dark: true,
  bg: 0x090f19,
  tints: [0x090f19, 0x0a101c, 0x08121a, 0x0b0f1b, 0x07131a, 0x0c0f1a, 0x0a1118, 0x090e1a, 0x090f19],
  amber: 0xffb02e,
  ice: 0x8fe9ff,
  line: 0x8fe9ff,
  ink: 0xdfeaff,
  panelBg: 'rgba(8,13,22,0.92)',
  codeFg: '#dfe9f5',
  codeKw: '#ffb02e',
  codeStr: '#a8f0c6',
  codeNum: '#8fe9ff',
  codeCm: '#6b7f99',
  weight: 1,
};

export const LIGHT: Palette = {
  dark: false,
  bg: 0xeef2f7,
  tints: [0xeef2f7, 0xecf1f7, 0xedf3f6, 0xeff1f8, 0xecf3f6, 0xf0f1f7, 0xedf2f5, 0xeef0f7, 0xeef2f7],
  amber: 0xc26a00,
  ice: 0x0b7da3,
  line: 0x24385c,
  ink: 0x1b2a45,
  panelBg: 'rgba(246,249,252,0.96)',
  codeFg: '#1b2a45',
  codeKw: '#b25e00',
  codeStr: '#1b7f55',
  codeNum: '#0b6f94',
  codeCm: '#6b7a93',
  weight: 1.9,
};
