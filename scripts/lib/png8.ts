/**
 * Pengecil PNG tanpa dependensi: baca PNG (RGB/RGBA 8-bit), kurangi ke palet <= 256 warna
 * (median cut berbasis galat kuadrat + dithering Floyd-Steinberg), lalu tulis PNG berpalet.
 * Dipakai skrip gambar pratinjau sosial supaya berkasnya ringan di pratinjau WhatsApp dan sejenisnya.
 */
import { deflateSync, inflateSync } from 'node:zlib';

export interface RawImage {
  width: number;
  height: number;
  /** RGBA, 4 byte per piksel. */
  rgba: Uint8Array;
}

export interface IndexedImage {
  width: number;
  height: number;
  /** r,g,b berurutan; panjang = 3 x jumlah warna. */
  palette: Uint8Array;
  /** satu byte per piksel: indeks ke palet. */
  indices: Uint8Array;
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  Buffer.from(data.buffer, data.byteOffset, data.length).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Membaca PNG 8-bit tanpa interlace: warna benar (RGB), RGBA, atau berpalet. Semua CRC diperiksa. */
export function decodePng(input: Uint8Array): RawImage {
  const buf = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('Bukan berkas PNG');
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let colorType = -1;
  let interlace = 0;
  let palette: Buffer | null = null;
  let trns: Buffer | null = null;
  const idat: Buffer[] = [];
  let ended = false;
  while (pos + 12 <= buf.length && !ended) {
    const len = buf.readUInt32BE(pos);
    if (pos + 12 + len > buf.length) throw new Error('PNG terpotong');
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (crc32(buf.subarray(pos + 4, pos + 8 + len)) !== buf.readUInt32BE(pos + 8 + len)) throw new Error(`CRC chunk ${type} salah`);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') ended = true;
    pos += 12 + len;
  }
  if (!width || !height) throw new Error('IHDR tidak ditemukan');
  if (depth !== 8 || interlace !== 0 || ![2, 3, 6].includes(colorType)) {
    throw new Error(`Format PNG tidak didukung (kedalaman ${depth}, tipe warna ${colorType}, interlace ${interlace})`);
  }
  if (colorType === 3 && !palette) throw new Error('PLTE tidak ditemukan');

  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const stride = width * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length !== (stride + 1) * height) throw new Error('Ukuran data PNG tidak cocok');
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0;
      const b = y > 0 ? px[dst - stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[dst - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) v += paeth(a, b, c);
      else if (filter !== 0) throw new Error(`Filter PNG tidak dikenal: ${filter}`);
      px[dst + x] = v & 255;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, n = width * height; i < n; i++) {
    if (colorType === 6) {
      rgba.set(px.subarray(i * 4, i * 4 + 4), i * 4);
    } else if (colorType === 2) {
      rgba[i * 4] = px[i * 3];
      rgba[i * 4 + 1] = px[i * 3 + 1];
      rgba[i * 4 + 2] = px[i * 3 + 2];
      rgba[i * 4 + 3] = 255;
    } else {
      const k = px[i];
      rgba[i * 4] = palette![k * 3];
      rgba[i * 4 + 1] = palette![k * 3 + 1];
      rgba[i * 4 + 2] = palette![k * 3 + 2];
      rgba[i * 4 + 3] = trns && k < trns.length ? trns[k] : 255;
    }
  }
  return { width, height, rgba };
}

/** Menulis PNG berpalet (tipe warna 3). Tiap baris memakai filter terbaik (heuristik jumlah mutlak). */
export function encodeIndexedPng(img: IndexedImage): Buffer {
  const { width, height, palette, indices } = img;
  if (indices.length !== width * height) throw new Error('Jumlah indeks tidak cocok dengan ukuran gambar');
  if (palette.length % 3 !== 0 || palette.length === 0 || palette.length > 768) throw new Error('Palet tidak valid');

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // kedalaman bit
  ihdr[9] = 3; // berpalet

  const raw = Buffer.alloc((width + 1) * height);
  const cand = [0, 1, 2, 3, 4].map(() => new Uint8Array(width));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cur = indices[y * width + x];
      const a = x > 0 ? indices[y * width + x - 1] : 0;
      const b = y > 0 ? indices[(y - 1) * width + x] : 0;
      const c = x > 0 && y > 0 ? indices[(y - 1) * width + x - 1] : 0;
      cand[0][x] = cur;
      cand[1][x] = (cur - a) & 255;
      cand[2][x] = (cur - b) & 255;
      cand[3][x] = (cur - ((a + b) >> 1)) & 255;
      cand[4][x] = (cur - paeth(a, b, c)) & 255;
    }
    let best = 0;
    let bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      let s = 0;
      for (let x = 0; x < width; x++) {
        const v = cand[f][x];
        s += v < 128 ? v : 256 - v;
      }
      if (s < bestScore) {
        bestScore = s;
        best = f;
      }
    }
    raw[y * (width + 1)] = best;
    raw.set(cand[best], y * (width + 1) + 1);
  }

  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('PLTE', palette),
    chunk('IDAT', deflateSync(raw, { level: 9, memLevel: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

interface Bin {
  r: number;
  g: number;
  b: number;
  n: number;
}

function boxStats(bins: Bin[], idx: number[]) {
  let n = 0;
  let sr = 0;
  let sg = 0;
  let sb = 0;
  for (const i of idx) {
    const q = bins[i];
    n += q.n;
    sr += q.r * q.n;
    sg += q.g * q.n;
    sb += q.b * q.n;
  }
  const mr = sr / n;
  const mg = sg / n;
  const mb = sb / n;
  let vr = 0;
  let vg = 0;
  let vb = 0;
  for (const i of idx) {
    const q = bins[i];
    vr += q.n * (q.r - mr) ** 2;
    vg += q.n * (q.g - mg) ** 2;
    vb += q.n * (q.b - mb) ** 2;
  }
  return { n, mean: [mr, mg, mb] as const, sse: vr + vg + vb, channel: vr >= vg && vr >= vb ? 0 : vg >= vb ? 1 : 2 };
}

export interface QuantizeOptions {
  /** Jumlah warna maksimum, 2..256. Bawaan 256. */
  maxColors?: number;
  /** Kekuatan dithering Floyd-Steinberg, 0..1. Bawaan 1. */
  dither?: number;
}

/** Median cut berbasis galat kuadrat berbobot (histogram 5 bit per kanal), lalu Floyd-Steinberg. Alfa diabaikan. */
export function quantize(img: RawImage, opts: QuantizeOptions = {}): IndexedImage {
  const maxColors = Math.min(256, Math.max(2, Math.floor(opts.maxColors ?? 256)));
  const dither = Math.min(1, Math.max(0, opts.dither ?? 1));
  const { width, height, rgba } = img;
  const total = width * height;
  if (rgba.length !== total * 4) throw new Error('Panjang data RGBA tidak cocok');

  // 1) histogram, rata-rata asli (8 bit) disimpan per kotak 5 bit
  const cnt = new Uint32Array(32768);
  const sumR = new Float64Array(32768);
  const sumG = new Float64Array(32768);
  const sumB = new Float64Array(32768);
  for (let i = 0; i < total; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    cnt[k]++;
    sumR[k] += r;
    sumG[k] += g;
    sumB[k] += b;
  }
  const bins: Bin[] = [];
  for (let k = 0; k < 32768; k++) if (cnt[k]) bins.push({ r: sumR[k] / cnt[k], g: sumG[k] / cnt[k], b: sumB[k] / cnt[k], n: cnt[k] });

  // 2) median cut
  type Box = { idx: number[]; sse: number; channel: number };
  const mk = (idx: number[]): Box => {
    const s = boxStats(bins, idx);
    return { idx, sse: s.sse, channel: s.channel };
  };
  const boxes: Box[] = [mk(bins.map((_, i) => i))];
  while (boxes.length < maxColors) {
    let pick = -1;
    let top = 0;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].idx.length > 1 && boxes[i].sse > top) {
        top = boxes[i].sse;
        pick = i;
      }
    }
    if (pick < 0) break;
    const box = boxes[pick];
    const key = (['r', 'g', 'b'] as const)[box.channel];
    const sorted = [...box.idx].sort((p, q) => bins[p][key] - bins[q][key]);
    let sum = 0;
    for (const i of sorted) sum += bins[i].n;
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < sorted.length - 1; i++) {
      acc += bins[sorted[i]].n;
      cut = i + 1;
      if (acc >= sum / 2) break;
    }
    boxes[pick] = mk(sorted.slice(0, cut));
    boxes.push(mk(sorted.slice(cut)));
  }

  const palette = new Uint8Array(boxes.length * 3);
  boxes.forEach((box, i) => {
    const s = boxStats(bins, box.idx);
    palette[i * 3] = Math.round(s.mean[0]);
    palette[i * 3 + 1] = Math.round(s.mean[1]);
    palette[i * 3 + 2] = Math.round(s.mean[2]);
  });
  const pn = boxes.length;

  // 3) pemetaan ke palet dengan Floyd-Steinberg
  const indices = new Uint8Array(total);
  let errCur = new Float32Array((width + 2) * 3);
  let errNext = new Float32Array((width + 2) * 3);
  for (let y = 0; y < height; y++) {
    errNext.fill(0);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const e = (x + 1) * 3;
      const r = Math.min(255, Math.max(0, rgba[i * 4] + errCur[e]));
      const g = Math.min(255, Math.max(0, rgba[i * 4 + 1] + errCur[e + 1]));
      const b = Math.min(255, Math.max(0, rgba[i * 4 + 2] + errCur[e + 2]));
      let best = 0;
      let bestD = Infinity;
      for (let p = 0; p < pn; p++) {
        const dr = r - palette[p * 3];
        const dg = g - palette[p * 3 + 1];
        const db = b - palette[p * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) {
          bestD = d;
          best = p;
          if (d === 0) break;
        }
      }
      indices[i] = best;
      if (dither > 0) {
        const er = (r - palette[best * 3]) * dither;
        const eg = (g - palette[best * 3 + 1]) * dither;
        const eb = (b - palette[best * 3 + 2]) * dither;
        errCur[e + 3] += (er * 7) / 16;
        errCur[e + 4] += (eg * 7) / 16;
        errCur[e + 5] += (eb * 7) / 16;
        errNext[e - 3] += (er * 3) / 16;
        errNext[e - 2] += (eg * 3) / 16;
        errNext[e - 1] += (eb * 3) / 16;
        errNext[e] += (er * 5) / 16;
        errNext[e + 1] += (eg * 5) / 16;
        errNext[e + 2] += (eb * 5) / 16;
        errNext[e + 3] += er / 16;
        errNext[e + 4] += eg / 16;
        errNext[e + 5] += eb / 16;
      }
    }
    [errCur, errNext] = [errNext, errCur];
  }
  return { width, height, palette, indices };
}

/** Rata-rata selisih mutlak per kanal (0..255) antara gambar asli dan versi berpalet. Untuk pemeriksaan mutu. */
export function meanAbsError(a: RawImage, b: IndexedImage): number {
  let s = 0;
  for (let i = 0; i < a.width * a.height; i++) {
    const k = b.indices[i] * 3;
    s += Math.abs(a.rgba[i * 4] - b.palette[k]) + Math.abs(a.rgba[i * 4 + 1] - b.palette[k + 1]) + Math.abs(a.rgba[i * 4 + 2] - b.palette[k + 2]);
  }
  return s / (a.width * a.height * 3);
}

/** Jalan pintas: PNG masuk, PNG berpalet keluar. */
export function shrinkPng(png: Uint8Array, opts: QuantizeOptions = {}): { png: Buffer; error: number; colors: number } {
  const raw = decodePng(png);
  const q = quantize(raw, opts);
  return { png: encodeIndexedPng(q), error: meanAbsError(raw, q), colors: q.palette.length / 3 };
}
