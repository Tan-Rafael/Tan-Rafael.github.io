import { useCallback, useEffect, useRef, useState } from 'react';
import { readString, writeString } from '../lib/storage';
import { createGame, start, step, tickMs, togglePause, turn, type Dir, type SnakeState, type Status } from '../lib/snake';
import { useSettings } from '../state/settings';
import { Icon } from './ui';

const COLS = 20;
const ROWS = 16;

const KEYS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };

function draw(c: HTMLCanvasElement, g: SnakeState): void {
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const css = getComputedStyle(c);
  const col = (n: string, d: string) => css.getPropertyValue(n).trim() || d;
  const cw = c.clientWidth;
  const ch = c.clientHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
    c.width = Math.round(cw * dpr);
    c.height = Math.round(ch * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cell = cw / COLS;
  ctx.fillStyle = col('--game-bg', '#0b1220');
  ctx.fillRect(0, 0, cw, ch);
  ctx.strokeStyle = col('--game-grid', 'rgba(143,233,255,.08)');
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(x * cell, 0);
    ctx.lineTo(x * cell, ch);
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.moveTo(0, y * cell);
    ctx.lineTo(cw, y * cell);
  }
  ctx.stroke();
  ctx.fillStyle = col('--game-food', '#ffb02e');
  ctx.beginPath();
  ctx.arc((g.food.x + 0.5) * cell, (g.food.y + 0.5) * cell, cell * 0.32, 0, Math.PI * 2);
  ctx.fill();
  g.snake.forEach((p, i) => {
    ctx.fillStyle = i === 0 ? col('--game-head', '#e6fbff') : col('--game-snake', '#8fe9ff');
    const pad = i === 0 ? 1 : 1.5;
    ctx.fillRect(p.x * cell + pad, p.y * cell + pad, cell - pad * 2, cell - pad * 2);
  });
}

export function Snake() {
  const { tr } = useSettings();
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<SnakeState>(createGame(COLS, ROWS));
  const acc = useRef(0);
  const dirty = useRef(true);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [ui, setUi] = useState<{ score: number; status: Status }>({ score: 0, status: 'ready' });
  const [best, setBest] = useState(() => Number(readString('snake-best')) || 0);
  const bestRef = useRef(best);

  const sync = useCallback(() => {
    const g = game.current;
    setUi((u) => (u.score === g.score && u.status === g.status ? u : { score: g.score, status: g.status }));
    if ((g.status === 'over' || g.status === 'won') && g.score > bestRef.current) {
      bestRef.current = g.score;
      setBest(g.score);
      writeString('snake-best', String(g.score));
    }
    dirty.current = true;
  }, []);

  const press = useCallback(
    (dir: Dir) => {
      let g = game.current;
      g = turn(g, dir);
      if (g.status === 'ready') g = start(g);
      game.current = g;
      sync();
    },
    [sync],
  );

  const primary = useCallback(() => {
    const g = game.current;
    if (g.status === 'over' || g.status === 'won') game.current = start(createGame(COLS, ROWS));
    else if (g.status === 'ready' || g.status === 'paused') game.current = start(g);
    else game.current = togglePause(g);
    acc.current = 0;
    sync();
    canvas.current?.focus({ preventScroll: true });
  }, [sync]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(200, now - last);
      last = now;
      const g = game.current;
      if (g.status === 'running') {
        acc.current += dt;
        let moved = false;
        while (acc.current >= tickMs(game.current.score) && game.current.status === 'running') {
          acc.current -= tickMs(game.current.score);
          game.current = step(game.current);
          moved = true;
        }
        if (moved) sync();
      }
      if (dirty.current && canvas.current) {
        dirty.current = false;
        draw(canvas.current, game.current);
      }
    };
    raf = requestAnimationFrame(loop);
    const pause = () => {
      if (game.current.status === 'running') {
        game.current = togglePause(game.current);
        sync();
      }
    };
    const onVis = () => document.hidden && pause();
    document.addEventListener('visibilitychange', onVis);
    const io = typeof IntersectionObserver === 'function' && canvas.current ? new IntersectionObserver(([e]) => e && !e.isIntersecting && pause(), { threshold: 0.2 }) : null;
    if (canvas.current) io?.observe(canvas.current);
    const onResize = () => (dirty.current = true);
    window.addEventListener('resize', onResize);
    const theme = new MutationObserver(() => (dirty.current = true));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', onResize);
      io?.disconnect();
      theme.disconnect();
    };
  }, [sync]);

  const onKey = (e: React.KeyboardEvent) => {
    const dir = KEYS[e.key];
    if (dir) {
      e.preventDefault();
      press(dir);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      primary();
    }
  };
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (t) touch.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    const t = e.changedTouches[0];
    touch.current = null;
    if (!s || !t) return;
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };

  const label =
    ui.status === 'running' ? tr('snake.pause') : ui.status === 'paused' ? tr('snake.resume') : ui.status === 'over' || ui.status === 'won' ? tr('snake.restart') : tr('snake.start');

  return (
    <div className="snake">
      <div className="snake__bar">
        <span>
          {tr('snake.score')} <b data-testid="snake-score">{ui.score}</b>
        </span>
        <span>
          {tr('snake.best')} <b data-testid="snake-best">{best}</b>
        </span>
        <button type="button" className="btn btn--primary btn--sm" onClick={primary} data-testid="snake-primary">
          <Icon name={ui.status === 'running' ? 'pause' : 'play'} size={14} />
          {label}
        </button>
      </div>
      <div className="snake__stage">
        <canvas
          ref={canvas}
          className="snake__canvas"
          tabIndex={0}
          // Papan dikendalikan keyboard: role application meminta pembaca layar meneruskan tombol panah.
          // eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role
          role="application"
          aria-label={`${tr('snake.board')}. ${tr('snake.hint')}`}
          onKeyDown={onKey}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          data-testid="snake-canvas"
        />
        {(ui.status === 'over' || ui.status === 'won') && (
          <div className="snake__over" role="status">
            {tr('snake.over')}: {ui.score}
          </div>
        )}
      </div>
      <div className="dpad" role="group" aria-label="D-pad">
        <button type="button" className="dpad__b dpad__up" aria-label={tr('snake.up')} onClick={() => press('up')}>
          <span aria-hidden="true">^</span>
        </button>
        <button type="button" className="dpad__b dpad__left" aria-label={tr('snake.left')} onClick={() => press('left')}>
          <span aria-hidden="true">&lt;</span>
        </button>
        <button type="button" className="dpad__b dpad__right" aria-label={tr('snake.right')} onClick={() => press('right')}>
          <span aria-hidden="true">&gt;</span>
        </button>
        <button type="button" className="dpad__b dpad__down" aria-label={tr('snake.down')} onClick={() => press('down')}>
          <span aria-hidden="true">v</span>
        </button>
      </div>
      <p className="note">{tr('snake.hint')}</p>
    </div>
  );
}
