/**
 * Hologram rasi di pinggir layar (kanvas 2D). Satu rasi per dimensi: garis tergambar mengikuti scroll,
 * cincin astrolab berputar pelan, bintang berkedip, pemindai melintas, dan keterangan kecil.
 * Murni gambar: tidak membaca DOM, sehingga tetap berfungsi tanpa WebGL.
 */
import { FIGURES, type Figure } from './figures';

export interface HoloPalette {
  dark: boolean;
  a: string;
  b: string;
  ink: string;
  /** Warna latar (RGB) untuk lingkaran tipis di belakang teks keterangan. */
  halo: string;
}
export const HOLO_DARK: HoloPalette = { dark: true, a: '143,233,255', b: '255,176,46', ink: '223,234,255', halo: '9,15,25' };
export const HOLO_LIGHT: HoloPalette = { dark: false, a: '11,111,148', b: '178,94,0', ink: '27,42,69', halo: '238,242,247' };

export interface HoloFrame {
  w: number;
  h: number;
  dpr: number;
  s: number;
  time: number;
  /** 0 = diam, 1 = animasi penuh. */
  mo: number;
  mobile: boolean;
  pal: HoloPalette;
  captions: readonly string[];
  /** Posisi sisi untuk dimensi k: 1 = kanan, -1 = kiri. */
  side: (k: number) => 1 | -1;
}

const TAU = Math.PI * 2;
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Visibilitas (0..1) dan progres gambar (0..1) rasi k untuk posisi s. */
export function holoPhase(k: number, s: number): { vis: number; draw: number } {
  const d = s - k;
  const draw = smooth(-0.9, -0.05, d);
  const vis = (1 - smooth(0.25, 0.95, d)) * smooth(-1, -0.45, d);
  return { vis, draw };
}

interface Projected {
  x: number;
  y: number;
  z: number;
}

function project(f: Figure, yaw: number, tilt: number, cx: number, cy: number, r: number, out: Projected[]): void {
  const cy1 = Math.cos(yaw);
  const sy1 = Math.sin(yaw);
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  for (let i = 0; i < f.points.length; i++) {
    const p = f.points[i] as readonly [number, number, number];
    const x1 = p[0] * cy1 + p[2] * sy1;
    const z1 = -p[0] * sy1 + p[2] * cy1;
    const y2 = p[1] * ct - z1 * st;
    const z2 = p[1] * st + z1 * ct;
    const persp = 1 / (1 - z2 * 0.28);
    const o = out[i] ?? (out[i] = { x: 0, y: 0, z: 0 });
    o.x = cx + x1 * r * persp;
    o.y = cy - y2 * r * persp;
    o.z = z2;
  }
}

const proj: Projected[] = [];

export function drawHolo(g: CanvasRenderingContext2D, fr: HoloFrame): void {
  const { w, h, dpr } = fr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const n = FIGURES.length;
  g.globalCompositeOperation = fr.pal.dark ? 'lighter' : 'source-over';
  const boost = fr.pal.dark ? 1 : 1.5;
  for (let k = 0; k < n; k++) {
    const { vis, draw } = holoPhase(k, fr.s);
    if (vis < 0.01) continue;
    const f = FIGURES[k] as Figure;
    const side = fr.side(k);
    const base = Math.min(w, h);
    const rad = fr.mobile ? Math.min(w * 0.17, h * 0.1) : Math.min(base * 0.175, w * 0.12);
    const cx = side > 0 ? w - rad * 1.35 - (fr.mobile ? 6 : 18) : rad * 1.35 + (fr.mobile ? 6 : 18);
    const cy = fr.mobile ? h * 0.2 : h * 0.46 + (k % 2 ? -1 : 1) * h * 0.03;
    const t = fr.time * fr.mo;
    const yaw = Math.sin(t * 0.35 + k) * 0.6 + (fr.s - k) * 1.1;
    const tilt = 0.25 + Math.sin(t * 0.23 + k * 2) * 0.1;
    project(f, yaw, tilt, cx, cy, rad * 0.78, proj);
    const alpha = vis * (fr.mobile ? 0.55 : 0.8);

    /* cincin astrolab */
    g.save();
    g.translate(cx, cy);
    g.rotate(t * 0.06 + k);
    g.lineWidth = 1;
    g.strokeStyle = `rgba(${fr.pal.a},${0.28 * alpha * boost})`;
    g.beginPath();
    g.arc(0, 0, rad, 0, TAU * clamp01(draw * 1.15));
    g.stroke();
    g.strokeStyle = `rgba(${fr.pal.a},${0.14 * alpha * boost})`;
    g.beginPath();
    g.arc(0, 0, rad * 0.82, 0, TAU * clamp01(draw * 1.3));
    g.stroke();
    const ticks = 48;
    g.strokeStyle = `rgba(${fr.pal.ink},${0.3 * alpha * (fr.pal.dark ? 1 : 1.2)})`;
    g.beginPath();
    for (let i = 0; i < ticks * clamp01(draw * 1.2); i++) {
      const a = (i / ticks) * TAU;
      const len = i % 6 === 0 ? 7 : 3;
      g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      g.lineTo(Math.cos(a) * (rad - len), Math.sin(a) * (rad - len));
    }
    g.stroke();
    g.restore();

    /* sisi, tergambar berurutan mengikuti scroll */
    const E = f.edges.length;
    const total = draw * E;
    g.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      g.lineWidth = pass === 0 ? 3.5 : 1.1;
      g.strokeStyle = `rgba(${fr.pal.a},${(pass === 0 ? 0.1 : 0.85) * alpha * (pass === 0 ? 1 : boost > 1 ? 1 : 1)})`;
      g.beginPath();
      for (let i = 0; i < E; i++) {
        const part = clamp01(total - i);
        if (part <= 0) break;
        const e = f.edges[i] as readonly [number, number];
        const p0 = proj[e[0]] as Projected;
        const p1 = proj[e[1]] as Projected;
        g.moveTo(p0.x, p0.y);
        g.lineTo(p0.x + (p1.x - p0.x) * part, p0.y + (p1.y - p0.y) * part);
      }
      g.stroke();
    }

    /* bintang: titik yang sudah terjangkau sisi tergambar */
    const reached = new Uint8Array(f.points.length);
    for (let i = 0; i < E; i++) {
      if (total - i <= 0) break;
      const e = f.edges[i] as readonly [number, number];
      reached[e[0]] = 1;
      if (total - i >= 1) reached[e[1]] = 1;
    }
    for (let i = 0; i < f.points.length; i++) {
      if (!reached[i]) continue;
      const p = proj[i] as Projected;
      const major = f.major.includes(i);
      const tw = 0.7 + 0.3 * Math.sin(t * 2.2 + i * 1.7 + k);
      const r0 = (major ? 2.8 : 1.7) * (0.85 + p.z * 0.18);
      const warm = major ? fr.pal.b : fr.pal.a;
      if (fr.pal.dark) {
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r0 * 5);
        gr.addColorStop(0, `rgba(${warm},${0.5 * alpha * tw})`);
        gr.addColorStop(1, `rgba(${warm},0)`);
        g.fillStyle = gr;
        g.beginPath();
        g.arc(p.x, p.y, r0 * 5, 0, TAU);
        g.fill();
      }
      g.fillStyle = `rgba(${warm},${Math.min(1, alpha * tw * (fr.pal.dark ? 1 : 1.25))})`;
      g.beginPath();
      g.arc(p.x, p.y, r0, 0, TAU);
      g.fill();
    }

    /* pemindai: pita tipis menyapu rasi dari atas ke bawah */
    if (fr.mo > 0) {
      const sc = ((t * 0.18 + k * 0.37) % 1) * 2 - 0.5;
      const y = cy - rad + sc * rad * 2;
      if (y > cy - rad && y < cy + rad) {
        const half = Math.sqrt(Math.max(0, rad * rad - (y - cy) * (y - cy)));
        const gr = g.createLinearGradient(cx - half, y, cx + half, y);
        gr.addColorStop(0, `rgba(${fr.pal.a},0)`);
        gr.addColorStop(0.5, `rgba(${fr.pal.a},${0.35 * alpha})`);
        gr.addColorStop(1, `rgba(${fr.pal.a},0)`);
        g.fillStyle = gr;
        g.fillRect(cx - half, y - 0.75, half * 2, 1.5);
      }
    }

    /* keterangan */
    const cap = fr.captions[k];
    if (cap && !fr.mobile) {
      g.globalCompositeOperation = 'source-over';
      g.font = '500 11px "Martian Mono Variable", ui-monospace, monospace';
      g.textAlign = side > 0 ? 'right' : 'left';
      g.lineJoin = 'round';
      g.lineWidth = 4;
      g.strokeStyle = `rgba(${fr.pal.halo},${0.78 * alpha})`;
      const tx = side > 0 ? cx + rad : cx - rad;
      const fig = `FIG.${String(k + 1).padStart(2, '0')}`;
      g.strokeText(fig, tx, cy + rad + 22);
      g.fillStyle = `rgba(${fr.pal.ink},${0.7 * alpha})`;
      g.fillText(fig, tx, cy + rad + 22);
      g.strokeText(cap.toUpperCase(), tx, cy + rad + 38);
      g.fillStyle = `rgba(${fr.pal.b},${0.95 * alpha})`;
      g.fillText(cap.toUpperCase(), tx, cy + rad + 38);
      g.globalCompositeOperation = fr.pal.dark ? 'lighter' : 'source-over';
    }
  }
  g.globalCompositeOperation = 'source-over';
}
