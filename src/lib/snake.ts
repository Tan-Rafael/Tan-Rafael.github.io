/** Logika Snake murni dan deterministik (rng disuntikkan). Tidak menyentuh DOM. */
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Point {
  x: number;
  y: number;
}
export type Status = 'ready' | 'running' | 'paused' | 'over' | 'won';

export interface SnakeState {
  cols: number;
  rows: number;
  /** Kepala di indeks 0. */
  snake: Point[];
  dir: Dir;
  queue: Dir[];
  food: Point;
  score: number;
  status: Status;
}

const VEC: Record<Dir, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function placeFood(cols: number, rows: number, snake: readonly Point[], rng: () => number): Point | null {
  const taken = new Set(snake.map((p) => p.y * cols + p.x));
  const free: Point[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!taken.has(y * cols + x)) free.push({ x, y });
  if (free.length === 0) return null;
  return free[Math.min(free.length - 1, Math.floor(rng() * free.length))] as Point;
}

export function createGame(cols = 20, rows = 16, rng: () => number = Math.random): SnakeState {
  const cy = Math.floor(rows / 2);
  const cx = Math.floor(cols / 3);
  const snake = [
    { x: cx, y: cy },
    { x: cx - 1, y: cy },
    { x: cx - 2, y: cy },
  ];
  return { cols, rows, snake, dir: 'right', queue: [], food: placeFood(cols, rows, snake, rng) as Point, score: 0, status: 'ready' };
}

/** Arah yang sedang berlaku untuk memutuskan belokan sah: yang terakhir di antrean, atau arah kini. */
const effectiveDir = (s: SnakeState): Dir => s.queue[s.queue.length - 1] ?? s.dir;

export function turn(s: SnakeState, dir: Dir): SnakeState {
  if (s.status === 'over' || s.status === 'won') return s;
  const last = effectiveDir(s);
  if (dir === last || dir === OPPOSITE[last] || s.queue.length >= 2) return s;
  return { ...s, queue: [...s.queue, dir] };
}

export function start(s: SnakeState): SnakeState {
  return s.status === 'ready' || s.status === 'paused' ? { ...s, status: 'running' } : s;
}

export function togglePause(s: SnakeState): SnakeState {
  if (s.status === 'running') return { ...s, status: 'paused' };
  if (s.status === 'paused') return { ...s, status: 'running' };
  return s;
}

export function step(s: SnakeState, rng: () => number = Math.random): SnakeState {
  if (s.status !== 'running') return s;
  const dir = s.queue[0] ?? s.dir;
  const queue = s.queue.slice(1);
  const v = VEC[dir];
  const head = s.snake[0] as Point;
  const next = { x: head.x + v.x, y: head.y + v.y };
  if (next.x < 0 || next.y < 0 || next.x >= s.cols || next.y >= s.rows) return { ...s, dir, queue, status: 'over' };
  const eating = next.x === s.food.x && next.y === s.food.y;
  // ekor bergerak maju kecuali sedang makan, jadi sel ekor boleh ditempati kepala
  const body = eating ? s.snake : s.snake.slice(0, -1);
  if (body.some((p) => p.x === next.x && p.y === next.y)) return { ...s, dir, queue, status: 'over' };
  const snake = [next, ...body];
  if (!eating) return { ...s, snake, dir, queue };
  const food = placeFood(s.cols, s.rows, snake, rng);
  if (!food) return { ...s, snake, dir, queue, score: s.score + 1, status: 'won' };
  return { ...s, snake, dir, queue, food, score: s.score + 1 };
}

/** Jeda antar langkah (md); makin tinggi skor makin cepat, dengan batas bawah. */
export const tickMs = (score: number): number => Math.max(70, 150 - score * 4);
