/**
 * Rasi hologram, satu per dimensi. Tiap rasi adalah titik 3D (x,y,z dalam kira-kira -1..1) dan sisi yang
 * menghubungkannya; urutan sisi menentukan urutan gambar saat scroll.
 */
export type P3 = readonly [number, number, number];
export interface Figure {
  id: string;
  points: readonly P3[];
  edges: ReadonlyArray<readonly [number, number]>;
  /** Titik terang yang dibuat lebih besar (bintang utama). */
  major: readonly number[];
}

const chain = (idx: number[]): Array<[number, number]> => idx.slice(1).map((v, i) => [idx[i] as number, v]);

function neuron(): Figure {
  const points: P3[] = [
    [0, 0, 0], [-0.5, 0.4, 0.1], [-0.85, 0.65, -0.1], [-0.55, -0.45, 0.15], [-0.9, -0.6, 0], [-0.2, 0.7, 0.2],
    [0.4, 0.05, -0.1], [0.75, 0, 0.1], [0.95, 0.35, 0], [1, -0.05, -0.15], [0.92, -0.4, 0.1], [-0.95, 0.15, 0.1],
  ];
  const edges: Array<[number, number]> = [[0, 1], [1, 2], [0, 3], [3, 4], [0, 5], [5, 1], [0, 6], [6, 7], [7, 8], [7, 9], [7, 10], [1, 11], [3, 11]];
  return { id: 'neuron', points, edges, major: [0, 7] };
}

function person(): Figure {
  const points: P3[] = [
    [0, 0.85, 0], [0, 0.6, 0], [-0.45, 0.45, 0], [0.45, 0.45, 0], [-0.6, 0, 0.1], [0.6, 0, 0.1], [-0.4, -0.4, 0.2], [0.4, -0.4, 0.2],
    [0, -0.15, 0], [-0.25, -0.6, 0], [0.25, -0.6, 0], [-0.3, -1, 0], [0.3, -1, 0],
  ];
  return { id: 'person', points, edges: [[0, 1], [1, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 7], [1, 8], [8, 9], [8, 10], [9, 11], [10, 12]], major: [0, 8] };
}

function serpent(): Figure {
  const points: P3[] = [];
  for (let i = 0; i < 12; i++) points.push([-0.95 + i * 0.17, 0.5 * Math.sin(i * 0.75), 0.25 * Math.cos(i * 0.75)]);
  points.push([1.1, 0.16, 0.3], [1.08, -0.1, 0.1]);
  const edges = chain([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  edges.push([11, 12], [11, 13]);
  return { id: 'serpent', points, edges, major: [0, 11] };
}

function tesseract(): Figure {
  const points: P3[] = [];
  for (const s of [0.9, 0.45]) for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) points.push([x * s, y * s, z * s * 0.8]);
  const edges: Array<[number, number]> = [];
  for (const base of [0, 8]) {
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) edges.push([base + i, base + (i | bit)]);
  }
  for (let i = 0; i < 8; i++) edges.push([i, 8 + i]);
  return { id: 'tesseract', points, edges, major: [0, 7, 15] };
}

function branch(): Figure {
  const points: P3[] = [
    [0, -0.9, 0], [0, -0.45, 0], [0, 0, 0], [0, 0.45, 0], [0, 0.9, 0], [0.5, -0.55, 0.1], [0.68, -0.05, 0.1], [0.5, 0.5, 0.1], [-0.5, -0.2, -0.1], [-0.42, 0.3, -0.1],
  ];
  return { id: 'branch', points, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5], [5, 6], [6, 7], [7, 3], [2, 8], [8, 9]], major: [4, 6] };
}

function stairs(): Figure {
  const points: P3[] = [
    [-0.95, -0.8, 0], [-0.95, -0.5, 0], [-0.6, -0.5, 0], [-0.6, -0.2, 0], [-0.25, -0.2, 0], [-0.25, 0.1, 0], [0.1, 0.1, 0], [0.1, 0.4, 0], [0.45, 0.4, 0],
  ];
  const cx = 0.78;
  const cy = 0.78;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    points.push([cx + Math.cos(a) * 0.3, cy + Math.sin(a) * 0.3, 0.05]);
  }
  const edges = chain([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  edges.push([8, 9]);
  for (let i = 0; i < 5; i++) edges.push([9 + i, 9 + ((i + 2) % 5)]);
  return { id: 'stairs', points, edges, major: [9, 0] };
}

function gamepad(): Figure {
  const points: P3[] = [
    [-0.9, 0.1, 0], [-0.7, 0.45, 0], [-0.3, 0.5, 0], [0.3, 0.5, 0], [0.7, 0.45, 0], [0.9, 0.1, 0], [0.75, -0.5, 0], [0.45, -0.35, 0], [-0.45, -0.35, 0], [-0.75, -0.5, 0],
    [-0.5, 0.05, 0.1], [-0.7, 0.05, 0.1], [-0.3, 0.05, 0.1], [-0.5, 0.25, 0.1], [-0.5, -0.15, 0.1],
    [0.55, 0.22, 0.1], [0.72, 0.05, 0.1], [0.55, -0.12, 0.1], [0.38, 0.05, 0.1],
  ];
  const edges = chain([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
  edges.push([10, 11], [10, 12], [10, 13], [10, 14], [15, 16], [16, 17], [17, 18], [18, 15]);
  return { id: 'gamepad', points, edges, major: [10, 16] };
}

function trail(): Figure {
  const pts: P3[] = [];
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    pts.push([-0.9 + t * 1.6, -0.8 + t * 1.5 + Math.sin(t * Math.PI * 2) * 0.28, Math.cos(t * 5) * 0.2]);
  }
  pts.push([0.7, 0.95, 0.05], [0.7, 0.62, 0.05], [1.0, 0.8, 0.05]);
  const edges = chain([0, 1, 2, 3, 4, 5, 6, 7]);
  edges.push([7, 8], [8, 9], [9, 10], [10, 8]);
  return { id: 'trail', points: pts, edges, major: [0, 10] };
}

function antenna(): Figure {
  const points: P3[] = [[-0.3, -0.9, 0], [0.3, -0.9, 0], [0, 0.2, 0], [-0.17, -0.35, 0], [0.17, -0.35, 0], [0, -0.9, 0.2]];
  const edges: Array<[number, number]> = [[0, 2], [1, 2], [3, 4], [0, 4], [1, 3], [5, 2]];
  const tip: P3 = points[2] as P3;
  for (const [r, side] of [[0.35, 1], [0.35, -1], [0.62, 1], [0.62, -1], [0.88, 1], [0.88, -1]] as const) {
    const first = points.length;
    for (let j = 0; j < 4; j++) {
      const a = ((j / 3) * 80 - 40) * (Math.PI / 180);
      points.push([tip[0] + side * Math.cos(a) * r, tip[1] + Math.sin(a) * r, 0]);
    }
    for (let j = 0; j < 3; j++) edges.push([first + j, first + j + 1]);
  }
  return { id: 'antenna', points, edges, major: [2] };
}

/** Urutan sama dengan SECTION_IDS: hero, about, skills, projects, github, roadmap, arcade, journey, contact. */
export const FIGURES: readonly Figure[] = [neuron(), person(), serpent(), tesseract(), branch(), stairs(), gamepad(), trail(), antenna()];
