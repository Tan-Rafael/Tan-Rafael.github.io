import { describe, expect, it } from 'vitest';
import { createGame, placeFood, start, step, tickMs, togglePause, turn, type SnakeState } from './snake';

const rng0 = () => 0;
const running = (o: Partial<SnakeState> = {}): SnakeState => start({ ...createGame(10, 8, rng0), ...o });

describe('snake', () => {
  it('belum bergerak sebelum dimulai, lalu maju satu sel per langkah', () => {
    const g = createGame(10, 8, rng0);
    expect(step(g)).toBe(g);
    const s = step(start(g));
    expect(s.snake[0]).toEqual({ x: g.snake[0]!.x + 1, y: g.snake[0]!.y });
    expect(s.snake).toHaveLength(3);
  });
  it('tidak boleh berbalik arah, dan antrean belokan dibatasi dua', () => {
    const g = running();
    expect(turn(g, 'left')).toBe(g);
    const a = turn(g, 'up');
    expect(a.queue).toEqual(['up']);
    const b = turn(a, 'left');
    expect(b.queue).toEqual(['up', 'left']);
    expect(turn(b, 'down')).toBe(b);
    expect(step(step(b)).dir).toBe('left');
  });
  it('dua tombol cepat berurutan menghasilkan belokan U yang sah, bukan tabrakan diri', () => {
    let g = running();
    g = turn(turn(g, 'up'), 'left');
    g = step(step(g));
    expect(g.status).toBe('running');
    expect(g.snake[0]).toEqual({ x: 2, y: 3 });
  });
  it('makan: tumbuh, skor naik, makanan pindah ke sel kosong', () => {
    const base = running();
    const head = base.snake[0]!;
    const g = { ...base, food: { x: head.x + 1, y: head.y } };
    const s = step(g, () => 0.5);
    expect(s.score).toBe(1);
    expect(s.snake).toHaveLength(4);
    expect(s.snake.some((p) => p.x === s.food.x && p.y === s.food.y)).toBe(false);
  });
  it('menabrak dinding mengakhiri permainan', () => {
    let g = running();
    for (let i = 0; i < 20 && g.status === 'running'; i++) g = step(g);
    expect(g.status).toBe('over');
    expect(step(g)).toBe(g);
    expect(turn(g, 'up')).toBe(g);
  });
  it('menabrak badan sendiri mengakhiri permainan, tapi mengejar ekor sendiri aman', () => {
    const loop = running({ snake: [{ x: 3, y: 3 }, { x: 3, y: 4 }, { x: 4, y: 4 }, { x: 4, y: 3 }], dir: 'right', food: { x: 9, y: 7 } });
    expect(step(loop).status).toBe('running'); // kepala ke sel ekor yang baru ditinggalkan
    const crash = running({ snake: [{ x: 3, y: 3 }, { x: 2, y: 3 }, { x: 2, y: 4 }, { x: 3, y: 4 }, { x: 4, y: 4 }, { x: 4, y: 3 }], dir: 'right', food: { x: 9, y: 7 } });
    const down = step(turn(crash, 'down'));
    expect(down.status).toBe('over');
  });
  it('menang saat papan penuh', () => {
    const g = running({ cols: 4, rows: 1, snake: [{ x: 2, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }], food: { x: 3, y: 0 }, dir: 'right' });
    const s = step(g);
    expect(s.status).toBe('won');
    expect(s.score).toBe(1);
  });
  it('placeFood tidak pernah memilih sel ular dan null bila penuh', () => {
    const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
    for (let i = 0; i < 20; i++) {
      const f = placeFood(2, 2, snake, () => i / 20)!;
      expect(snake.some((p) => p.x === f.x && p.y === f.y)).toBe(false);
    }
    expect(placeFood(2, 1, snake, rng0)).toBeNull();
  });
  it('jeda dan lanjut; kecepatan naik lalu tertahan di batas', () => {
    const g = running();
    const p = togglePause(g);
    expect(p.status).toBe('paused');
    expect(step(p)).toBe(p);
    expect(togglePause(p).status).toBe('running');
    expect(tickMs(0)).toBe(150);
    expect(tickMs(5)).toBeLessThan(tickMs(0));
    expect(tickMs(500)).toBe(70);
  });
});
