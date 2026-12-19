/** Matematika pengungkapan kata dan gambar tali laser. Pemanggil membersihkan kanvas sebelum menggambar satu atau beberapa tali. */
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Seberapa jauh teks seksi k terungkap (0..1) untuk posisi s. Penuh dalam jarak 0.25, kosong pada 0.75. */
export function sectionReveal(k: number, s: number): number {
  return clamp01((0.75 - Math.abs(s - k)) / 0.5);
}

/** Opasitas panel seksi k: penuh di dekat seksinya, memudar saat berpindah. */
export function panelAlpha(k: number, s: number): number {
  const d = Math.abs(s - k);
  const t = clamp01((0.85 - d) / 0.3);
  return t * t * (3 - 2 * t);
}

export interface WordState {
  /** Jumlah kata yang sudah tampil. */
  shown: number;
  /** Indeks kata yang sedang "ditulis" laser (kata terakhir yang tampil, atau kata pertama bila belum ada). */
  head: number;
}

export function wordState(reveal: number, total: number): WordState {
  if (total <= 0) return { shown: 0, head: 0 };
  if (reveal >= 1) return { shown: total, head: total - 1 };
  const shown = Math.floor(clamp01(reveal) * total + 1e-9);
  return { shown, head: Math.max(0, Math.min(total - 1, shown - 1)) };
}

export interface Pt {
  x: number;
  y: number;
}
export interface LaserPalette {
  dark: boolean;
  a: string;
  b: string;
  ink: string;
}
export interface LaserFrame {
  w: number;
  h: number;
  dpr: number;
  time: number;
  /** Amplitudo gerak 0..1; 0 menggambar garis tenang. */
  mo: number;
  from: Pt;
  to: Pt;
  strength: number;
  pal: LaserPalette;
}

/** Titik pada kurva tali: Bezier kubik dengan lengkung (sag) dan getaran yang meredam di kedua ujung. */
export function ropePoint(from: Pt, to: Pt, u: number, time: number, amp: number): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const sag = Math.min(90, len * 0.16);
  const c1 = { x: from.x + dx * 0.33 + nx * sag, y: from.y + dy * 0.33 + ny * sag };
  const c2 = { x: from.x + dx * 0.7 + nx * sag * 0.4, y: from.y + dy * 0.7 + ny * sag * 0.4 };
  const v = 1 - u;
  const x = v * v * v * from.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * to.x;
  const y = v * v * v * from.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * to.y;
  const wob = Math.sin(u * Math.PI) * amp * Math.sin(u * 11 - time * 5);
  return { x: x + nx * wob, y: y + ny * wob };
}

export function drawLaser(g: CanvasRenderingContext2D, fr: LaserFrame): void {
  g.setTransform(fr.dpr, 0, 0, fr.dpr, 0, 0);
  if (fr.strength < 0.01) return;
  const a = fr.strength;
  const N = 56;
  const amp = 4 * fr.mo;
  const pts: Pt[] = [];
  for (let i = 0; i <= N; i++) pts.push(ropePoint(fr.from, fr.to, i / N, fr.time, amp));
  g.globalCompositeOperation = fr.pal.dark ? 'lighter' : 'source-over';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const grad = g.createLinearGradient(fr.from.x, fr.from.y, fr.to.x, fr.to.y);
  grad.addColorStop(0, `rgba(${fr.pal.b},${0.0})`);
  grad.addColorStop(0.18, `rgba(${fr.pal.b},${0.9 * a})`);
  grad.addColorStop(1, `rgba(${fr.pal.a},${0.95 * a})`);
  const widths = fr.pal.dark ? [7, 3, 1.2] : [5, 2.4, 1.3];
  const alphas = fr.pal.dark ? [0.1, 0.28, 1] : [0.08, 0.2, 0.95];
  for (let pass = 0; pass < 3; pass++) {
    g.globalAlpha = (alphas[pass] as number) * (pass === 2 ? 1 : a);
    g.lineWidth = widths[pass] as number;
    g.strokeStyle = pass === 2 ? grad : grad;
    g.beginPath();
    pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.stroke();
  }
  g.globalAlpha = 1;
  /* paket data yang meluncur sepanjang tali */
  if (fr.mo > 0) {
    for (let i = 0; i < 3; i++) {
      const u = (fr.time * 0.55 + i / 3) % 1;
      const p = ropePoint(fr.from, fr.to, u, fr.time, amp);
      g.fillStyle = `rgba(${fr.pal.ink},${0.9 * a})`;
      g.beginPath();
      g.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
      g.fill();
    }
  }
  /* kilau di ujung kata */
  const r = 22 + (fr.mo > 0 ? Math.sin(fr.time * 9) * 3 : 0);
  const fl = g.createRadialGradient(fr.to.x, fr.to.y, 0, fr.to.x, fr.to.y, r);
  fl.addColorStop(0, `rgba(${fr.pal.a},${0.7 * a})`);
  fl.addColorStop(1, `rgba(${fr.pal.a},0)`);
  g.fillStyle = fl;
  g.beginPath();
  g.arc(fr.to.x, fr.to.y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = `rgba(${fr.pal.ink},${0.55 * a})`;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(fr.to.x - 12, fr.to.y);
  g.lineTo(fr.to.x + 12, fr.to.y);
  g.moveTo(fr.to.x, fr.to.y - 7);
  g.lineTo(fr.to.x, fr.to.y + 7);
  g.stroke();
  /* penanda di sumber */
  g.strokeStyle = `rgba(${fr.pal.b},${0.8 * a})`;
  g.beginPath();
  g.arc(fr.from.x, fr.from.y, 5, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = `rgba(${fr.pal.b},${a})`;
  g.beginPath();
  g.arc(fr.from.x, fr.from.y, 2, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'source-over';
}
