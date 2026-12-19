import * as THREE from 'three';
import { canvasTexture, roundRect } from './util';
import type { Palette } from './palette';

const KW = /^(import|class|def|for|in|return|if|else|print|self|from|as|with|while|True|False|None)$/;
const MONO = '"Martian Mono Variable","Martian Mono",ui-monospace,Menlo,Consolas,monospace';

export interface CodePanelOptions {
  w: number;
  h: number;
  px: number;
  lines: string[];
  accent: 'amber' | 'ice';
  title: string;
  typing: boolean;
}

export interface CodePanel {
  group: THREE.Group;
  tex: THREE.CanvasTexture;
  update(dt: number, mo: number): void;
  setTheme(p: Palette): void;
}

/** Jendela kode melayang dengan Python yang "diketik". Teks digambar ke canvas lalu dipakai sebagai tekstur. */
export function createCodePanel(o: CodePanelOptions, pal: Palette): CodePanel {
  const W = o.px;
  const H = Math.round((W * o.h) / o.w);
  const { tex, ctx: g } = canvasTexture(W, H);
  const total = o.lines.reduce((n, l) => n + l.length + 1, 0);
  const st = { chars: o.typing ? 0 : 1e9, last: -1, done: false };
  let p = pal;
  const fs = Math.min(Math.round(H / (o.lines.length + 3.4)), Math.round(W / 34));

  function draw() {
    const acc = '#' + (o.accent === 'amber' ? p.amber : p.ice).toString(16).padStart(6, '0');
    g.clearRect(0, 0, W, H);
    g.fillStyle = p.panelBg;
    roundRect(g, 2, 2, W - 4, H - 4, W * 0.02);
    g.fill();
    g.strokeStyle = acc;
    g.globalAlpha = 0.7;
    g.lineWidth = 3;
    g.stroke();
    g.globalAlpha = 1;
    const bar = Math.round(H * 0.095);
    g.fillStyle = p.dark ? 'rgba(255,255,255,0.06)' : 'rgba(20,35,60,0.07)';
    g.fillRect(4, 4, W - 8, bar);
    ['#ff6f61', '#ffb02e', '#5be49b'].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(bar * 0.7 + i * bar * 0.55, bar * 0.55, bar * 0.14, 0, 6.3);
      g.fill();
    });
    g.font = `${Math.round(bar * 0.42)}px ${MONO}`;
    g.fillStyle = p.codeCm;
    g.textBaseline = 'middle';
    g.fillText(o.title, bar * 2.6, bar * 0.58);
    g.font = `${fs}px ${MONO}`;
    g.textBaseline = 'alphabetic';
    const cw = g.measureText('M').width;
    const left = W * 0.05;
    let y = bar + fs * 1.55;
    let rem = Math.floor(st.chars);
    for (const ln of o.lines) {
      const shown = ln.slice(0, Math.max(0, rem));
      let x = left;
      rem -= ln.length + 1;
      const re = /(#.*$|"[^"]*"|\b[A-Za-z_]+\b|\d+(?:\.\d+)?)/g;
      let m: RegExpExecArray | null;
      let idx = 0;
      while ((m = re.exec(shown))) {
        if (m.index > idx) x += (m.index - idx) * cw;
        const s = m[0];
        g.fillStyle = s.startsWith('#') ? p.codeCm : s.startsWith('"') ? p.codeStr : /^\d/.test(s) ? p.codeNum : KW.test(s) ? p.codeKw : p.codeFg;
        g.fillText(s, x, y);
        x += s.length * cw;
        idx = m.index + s.length;
      }
      if (rem <= 0 && o.typing) {
        g.fillStyle = acc;
        g.fillRect(left + shown.length * cw + 2, y - fs * 0.85, cw * 0.6, fs);
        break;
      }
      y += fs * 1.34;
    }
    tex.needsUpdate = true;
  }
  draw();

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(o.w, o.h, 12, 7),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  );
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group,
    tex,
    update(dt, mo) {
      if (!o.typing) return;
      if (mo <= 0) {
        if (!st.done) {
          st.done = true;
          st.chars = total;
          draw();
        }
        return;
      }
      if (st.done) {
        st.done = false;
        st.chars = 0;
      }
      st.chars += dt * 34 * (0.5 + mo);
      if (st.chars > total + 60) st.chars = 0;
      const q = Math.floor(st.chars / 2);
      if (q !== st.last) {
        st.last = q;
        draw();
      }
    },
    setTheme(next) {
      p = next;
      draw();
    },
  };
}
