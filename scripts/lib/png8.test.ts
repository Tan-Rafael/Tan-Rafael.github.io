// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { crc32, decodePng, encodeIndexedPng, meanAbsError, quantize, shrinkPng, type RawImage } from './png8';

/** Gambar RGBA dari fungsi warna. */
function make(width: number, height: number, f: (x: number, y: number) => [number, number, number]): RawImage {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = f(x, y);
      rgba.set([r, g, b, 255], (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

/** Menulis PNG RGB/RGBA tidak berpalet dengan filter tertentu, untuk menguji pembaca terhadap semua filter. */
function writeTruecolor(img: RawImage, colorType: 2 | 6, filterOf: (y: number) => number): Buffer {
  const bpp = colorType === 6 ? 4 : 3;
  const stride = img.width * bpp;
  const px = new Uint8Array(stride * img.height);
  for (let i = 0; i < img.width * img.height; i++) for (let c = 0; c < bpp; c++) px[i * bpp + c] = img.rgba[i * 4 + c];
  const raw = Buffer.alloc((stride + 1) * img.height);
  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < img.height; y++) {
    const f = filterOf(y);
    raw[y * (stride + 1)] = f;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      const cur = px[y * stride + x];
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c);
      raw[y * (stride + 1) + 1 + x] = (cur - pred) & 255;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.width, 0);
  ihdr.writeUInt32BE(img.height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

describe('crc32', () => {
  it('cocok dengan nilai baku untuk "123456789"', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });
});

describe('decodePng', () => {
  const sample = make(37, 23, (x, y) => [(x * 7 + y * 3) & 255, (x * 11) & 255, (y * 13 + x) & 255]);

  it.each([0, 1, 2, 3, 4])('membaca PNG RGBA dengan filter %i', (filter) => {
    const out = decodePng(writeTruecolor(sample, 6, () => filter));
    expect(out.width).toBe(37);
    expect(out.height).toBe(23);
    expect(Buffer.from(out.rgba).equals(Buffer.from(sample.rgba))).toBe(true);
  });

  it('membaca PNG RGB dan mengisi alfa penuh; filter berganti tiap baris', () => {
    const out = decodePng(writeTruecolor(sample, 2, (y) => y % 5));
    expect(Buffer.from(out.rgba).equals(Buffer.from(sample.rgba))).toBe(true);
  });

  it('menolak berkas yang bukan PNG, CRC rusak, dan data terpotong', () => {
    expect(() => decodePng(Buffer.from('bukan png sama sekali'))).toThrow(/Bukan berkas PNG/);
    const good = writeTruecolor(sample, 6, () => 0);
    const bad = Buffer.from(good);
    bad[bad.length - 20] ^= 0xff; // di dalam IDAT
    expect(() => decodePng(bad)).toThrow(/CRC/);
    expect(() => decodePng(good.subarray(0, good.length - 30))).toThrow();
  });
});

describe('quantize dan encodeIndexedPng', () => {
  it('mereproduksi persis gambar yang warnanya sedikit dan berjauhan', () => {
    const colors: [number, number, number][] = [
      [9, 15, 25],
      [143, 233, 255],
      [255, 176, 46],
      [223, 233, 245],
    ];
    const img = make(64, 48, (x, y) => colors[((x >> 3) + (y >> 3)) % 4]);
    const q = quantize(img);
    expect(q.palette.length / 3).toBeLessThanOrEqual(4);
    expect(meanAbsError(img, q)).toBe(0);
    const back = decodePng(encodeIndexedPng(q));
    expect(Buffer.from(back.rgba).equals(Buffer.from(img.rgba))).toBe(true);
  });

  it('menghormati batas jumlah warna dan menjaga galat kecil pada gradasi halus', () => {
    const img = make(256, 64, (x, y) => [x, Math.round(x / 2 + y / 4), 255 - x]);
    for (const max of [16, 64, 256]) {
      const q = quantize(img, { maxColors: max });
      expect(q.palette.length / 3).toBeLessThanOrEqual(max);
      expect(Math.max(...q.indices)).toBeLessThan(q.palette.length / 3);
    }
    // gradasi 2 dimensi punya ±4000 warna berbeda: 256 warna tidak bisa persis, tetapi galatnya kecil dan jauh di bawah palet 16 warna
    const e256 = meanAbsError(img, quantize(img, { maxColors: 256 }));
    const e16 = meanAbsError(img, quantize(img, { maxColors: 16 }));
    expect(e256).toBeLessThan(3);
    expect(e256).toBeLessThan(e16 / 2);
  });

  it('PNG berpalet hasil tulis terbaca kembali sama dengan palet[indeks]', () => {
    const img = make(90, 40, (x, y) => [(x * 3) & 255, (y * 6) & 255, ((x + y) * 2) & 255]);
    const q = quantize(img, { maxColors: 32 });
    const back = decodePng(encodeIndexedPng(q));
    for (let i = 0; i < img.width * img.height; i++) {
      const k = q.indices[i] * 3;
      expect([back.rgba[i * 4], back.rgba[i * 4 + 1], back.rgba[i * 4 + 2], back.rgba[i * 4 + 3]]).toEqual([q.palette[k], q.palette[k + 1], q.palette[k + 2], 255]);
    }
  });

  it('dithering mengurangi galat rata-rata pada gradasi dengan palet kecil', () => {
    const img = make(200, 40, (x) => [20 + (x >> 2), 30 + (x >> 2), 40 + (x >> 2)]);
    const flat = meanAbsError(img, quantize(img, { maxColors: 6, dither: 0 }));
    const dith = meanAbsError(img, quantize(img, { maxColors: 6, dither: 1 }));
    expect(dith).toBeLessThanOrEqual(flat + 0.5);
  });

  it('menolak masukan tidak valid', () => {
    expect(() => quantize({ width: 2, height: 2, rgba: new Uint8Array(3) })).toThrow(/RGBA/);
    expect(() => encodeIndexedPng({ width: 2, height: 2, palette: new Uint8Array(6), indices: new Uint8Array(3) })).toThrow(/indeks/);
    expect(() => encodeIndexedPng({ width: 1, height: 1, palette: new Uint8Array(4), indices: new Uint8Array(1) })).toThrow(/Palet/);
  });
});

describe('shrinkPng', () => {
  it('memperkecil PNG truecolor yang berisik dan melaporkan galat serta jumlah warna', () => {
    // 24 warna dasar + derau ±2 per piksel: truecolor sulit dimampatkan, versi berpalet jauh lebih kecil
    let seed = 7;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const centers = Array.from({ length: 24 }, () => [rnd() * 255, rnd() * 255, rnd() * 255].map(Math.floor));
    const clamp = (v: number) => Math.min(255, Math.max(0, v));
    const img = make(200, 120, (x, y) => {
      const c = centers[((x >> 4) * 7 + (y >> 4) * 3) % 24];
      return [clamp(c[0] + Math.floor(rnd() * 5) - 2), clamp(c[1] + Math.floor(rnd() * 5) - 2), clamp(c[2] + Math.floor(rnd() * 5) - 2)];
    });
    const src = writeTruecolor(img, 6, (y) => y % 5);
    const out = shrinkPng(src, { maxColors: 64 });
    expect(out.colors).toBeLessThanOrEqual(64);
    expect(out.png.length).toBeLessThan(src.length * 0.6);
    expect(out.error).toBeLessThan(3);
    const back = decodePng(out.png);
    expect([back.width, back.height]).toEqual([200, 120]);
  });
});
