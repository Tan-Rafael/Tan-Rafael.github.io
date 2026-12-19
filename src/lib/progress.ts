/**
 * Indeks seksi kontinu `s` dari posisi scroll. Seksi yang lebih tinggi dari layar punya "dataran":
 * selama layar sepenuhnya berada di dalamnya, s tepat sama dengan indeksnya (modul 3D utuh).
 * Perpindahan terjadi di antara dataran, jadi dunia hanya pecah saat benar-benar berpindah seksi.
 */
export interface Box {
  top: number;
  height: number;
}

export function computeProgress(boxes: readonly Box[], scrollY: number, vh: number, docHeight?: number): number {
  const n = boxes.length;
  if (n === 0) return 0;
  const half = vh / 2;
  const a = boxes.map((b) => b.top + Math.min(vh, b.height) / 2);
  const z = boxes.map((b) => b.top + b.height - Math.min(vh, b.height) / 2);
  const y = scrollY + half;
  if (docHeight !== undefined && scrollY + vh >= docHeight - 2) return n - 1;
  if (y <= (a[0] as number)) return 0;
  for (let k = 0; k < n; k++) {
    const ak = a[k] as number;
    const zk = Math.max(ak, z[k] as number);
    if (y <= zk) return k;
    const next = a[k + 1];
    if (next !== undefined && y < next) return k + (y - zk) / Math.max(1, next - zk);
  }
  return n - 1;
}

/** scrollY yang membuat s tepat k (sisi atas seksi bila lebih tinggi dari layar). */
export function scrollTargetFor(box: Box, vh: number): number {
  return Math.max(0, box.top + Math.min(vh, box.height) / 2 - vh / 2);
}

export interface Tracker {
  get(): number;
  boxes(): readonly Box[];
  refresh(): void;
  dispose(): void;
}

/** Pelacak berbasis DOM: mengukur ulang hanya saat ukuran berubah (ResizeObserver), bukan tiap frame. */
export function createTracker(getEls: () => HTMLElement[]): Tracker {
  let els: HTMLElement[] = [];
  let cache: Box[] = [];
  let dirty = true;
  const mark = () => {
    dirty = true;
  };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(mark) : null;
  const measure = () => {
    const next = getEls();
    if (next.length !== els.length || next.some((e, i) => e !== els[i])) {
      ro?.disconnect();
      els = next;
      els.forEach((e) => ro?.observe(e));
    }
    const sy = window.scrollY;
    cache = els.map((e) => {
      const r = e.getBoundingClientRect();
      return { top: r.top + sy, height: r.height };
    });
    dirty = false;
  };
  window.addEventListener('resize', mark);
  void document.fonts?.ready.then(mark);
  return {
    get() {
      if (dirty) measure();
      return computeProgress(cache, window.scrollY, window.innerHeight, document.documentElement.scrollHeight);
    },
    boxes() {
      if (dirty) measure();
      return cache;
    },
    refresh: mark,
    dispose() {
      ro?.disconnect();
      window.removeEventListener('resize', mark);
    },
  };
}
