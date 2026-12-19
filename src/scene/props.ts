import * as THREE from 'three';
import { canvasTexture, glowTexture, hexCss, roundRect } from './util';
import type { Palette } from './palette';

const MONO = '"Martian Mono Variable","Martian Mono",ui-monospace,Menlo,Consolas,monospace';

export function std(color: number, roughness = 0.7, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
export const basic = (color: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color });

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function cyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, seg = 16): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export function halo(color: number, size: number, opacity: number): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity }));
  s.scale.set(size, size, 1);
  s.userData.baseOpacity = opacity;
  return s;
}

export interface Label {
  sprite: THREE.Sprite;
  /** Lebar dasar (satuan dunia). */
  width: number;
  redraw(text: string, color: number): void;
}

/** Label teks monospace sebagai sprite. */
export function createLabel(text: string, color: number, width: number): Label {
  const { tex, ctx: g, w: W, h: H } = canvasTexture(768, 128);
  const draw = (t: string, c: number) => {
    g.clearRect(0, 0, W, H);
    g.font = `600 60px ${MONO}`;
    g.fillStyle = hexCss(c);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, W / 2, H / 2);
    tex.needsUpdate = true;
  };
  draw(text, color);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(width, width / 6, 1);
  return { sprite, width, redraw: draw };
}

export interface Cassette {
  group: THREE.Group;
  hit: THREE.Mesh;
  setInfo(title: string, sub: string, id: string): void;
  update(dt: number, mo: number): void;
  setTheme(p: Palette): void;
}

/** Kaset 1.0 x 0.645 x 0.1 dengan label judul. Repo ditampilkan sebagai kaset yang bisa diklik. */
export function createCassette(accentHex: number): Cassette {
  const W = 512;
  const H = 330;
  const { tex, ctx: g } = canvasTexture(W, H);
  let title = '';
  let sub = '';
  const draw = () => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1c2033';
    roundRect(g, 0, 0, W, H, 26);
    g.fill();
    g.fillStyle = '#efe7d2';
    roundRect(g, 34, 26, W - 68, 150, 10);
    g.fill();
    g.fillStyle = hexCss(accentHex);
    g.fillRect(34, 26, W - 68, 30);
    g.fillStyle = '#16182a';
    g.font = `700 38px ${MONO}`;
    g.textBaseline = 'alphabetic';
    g.fillText(title.length > 16 ? title.slice(0, 15) + '…' : title, 52, 118);
    g.font = `400 22px ${MONO}`;
    g.fillStyle = '#4a4f68';
    g.fillText(sub.slice(0, 26), 52, 156);
    g.fillStyle = '#0b0d16';
    roundRect(g, 118, 196, 276, 82, 41);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#1c2033';
    g.beginPath();
    g.moveTo(60, H);
    g.lineTo(90, 292);
    g.lineTo(422, 292);
    g.lineTo(452, H);
    g.fill();
    g.fillStyle = '#05060b';
    [150, 362].forEach((x) => {
      g.beginPath();
      g.arc(x, 312, 9, 0, 6.3);
      g.fill();
    });
    tex.needsUpdate = true;
  };
  draw();
  const side = std(0x151829, 0.8);
  const front = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.55 });
  const group = new THREE.Group();
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1, 0.645, 0.1, 4, 3, 1), [side, side, side, side, front, side]);
  group.add(hit);
  const reels = [-0.2, 0.2].map((x) => {
    const r = new THREE.Mesh(new THREE.CircleGeometry(0.07, 6), new THREE.MeshBasicMaterial({ color: 0xf2eee0 }));
    r.position.set(x * 0.98, -0.0545, 0.052);
    group.add(r);
    return r;
  });
  return {
    group,
    hit,
    setInfo(t, s, id) {
      title = t;
      sub = s;
      hit.userData.id = id;
      draw();
    },
    update(dt, mo) {
      if (mo > 0) reels.forEach((r, i) => (r.rotation.z -= dt * (1.4 + i * 0.5) * mo));
    },
    setTheme() {},
  };
}

export interface Desk {
  group: THREE.Group;
  screen: THREE.Mesh;
}

/** Meja kerja: layar, papan ketik, lampu, tanaman, buku. Disusun dari primitif tanpa model eksternal. */
export function createDesk(screenTex: THREE.Texture): Desk {
  const g = new THREE.Group();
  const wood = std(0x7a5a3c, 0.8);
  const dark = std(0x1b2230, 0.5, 0.2);
  const lamp = 0xffb02e;
  box(2.7, 0.07, 1.1, wood, 0, 0.78, 0, g);
  [-1.22, 1.22].forEach((x) => box(0.07, 0.78, 0.95, std(0x2c3340, 0.6), x, 0.39, 0, g));
  box(0.5, 0.025, 0.3, dark, 0, 0.825, -0.22, g);
  box(0.07, 0.34, 0.05, dark, 0, 1.0, -0.3, g);
  box(1.3, 0.76, 0.06, dark, 0, 1.5, -0.3, g);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.66, 6, 4), new THREE.MeshBasicMaterial({ map: screenTex }));
  scr.position.set(0, 1.5, -0.268);
  g.add(scr);
  const kb = canvasTexture(256, 90, (x, w, h) => {
    x.fillStyle = '#242c3c';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#3a4560';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 14; c++) x.fillRect(8 + c * 17.2, 8 + r * 19, 14, 15);
  });
  const kbm = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.025, 0.26), [dark, dark, new THREE.MeshStandardMaterial({ map: kb.tex, roughness: 0.6 }), dark, dark, dark]);
  kbm.position.set(0, 0.826, 0.2);
  g.add(kbm);
  const ms = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), dark);
  ms.scale.set(0.8, 0.5, 1.3);
  ms.position.set(0.6, 0.83, 0.22);
  g.add(ms);
  cyl(0.12, 0.14, 0.03, dark, -1.05, 0.83, -0.1, g, 20);
  const metal = std(0xb9c0cf, 0.3, 0.7);
  cyl(0.011, 0.011, 0.55, metal, -1.05, 1.1, -0.1, g, 8).rotation.z = 0.25;
  cyl(0.011, 0.011, 0.45, metal, -0.93, 1.5, -0.1, g, 8).rotation.z = -0.9;
  const hd = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.2, 18, 1, true), new THREE.MeshStandardMaterial({ color: lamp, emissive: lamp, emissiveIntensity: 0.9, side: THREE.DoubleSide }));
  hd.position.set(-0.72, 1.62, -0.1);
  hd.rotation.z = 0.7;
  g.add(hd);
  cyl(0.05, 0.045, 0.1, std(0xe9e4d6, 0.5), 1.0, 0.865, 0.15, g, 14);
  cyl(0.07, 0.055, 0.1, std(0xb0603c, 0.9), 1.1, 0.865, -0.25, g, 12);
  [[0, 0.1, 0], [0.05, 0.16, 0.03], [-0.05, 0.15, -0.02], [0, 0.2, -0.03]].forEach((p, i) => {
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06 + i * 0.004, 0), std(0x3fa86b, 0.8));
    l.position.set(1.1 + (p[0] as number), 0.86 + (p[1] as number), -0.25 + (p[2] as number));
    g.add(l);
  });
  ([[0x3b6ea5, 0.3, 0.05], [0xc8553d, 0.26, 0.045], [0x5aa46a, 0.22, 0.04]] as const).forEach((b, i) => {
    box(b[1], b[2], 0.2, std(b[0], 0.8), -0.62, 0.84 + i * 0.045, -0.3, g).rotation.y = 0.12 * (i - 1);
  });
  return { group: g, screen: scr };
}

export interface Arcade {
  group: THREE.Group;
  setScreen(on: boolean): void;
  setTheme(p: Palette): void;
}

/** Kabinet arcade mini dengan layar prompt Python. */
export function createArcade(): Arcade {
  const g = new THREE.Group();
  const trim = 0xffb02e;
  const body = std(0x172235, 0.55, 0.1);
  box(1.0, 0.95, 0.85, body, 0, 0.475, 0, g);
  box(1.0, 0.1, 0.52, std(0x0d1420, 0.5), 0, 1.0, 0.46, g).rotation.x = -0.35;
  box(1.0, 0.95, 0.6, body, 0, 1.43, -0.12, g);
  box(0.86, 0.66, 0.03, basic(0x03040a), 0, 1.46, 0.185, g).rotation.x = -0.12;
  const scr = canvasTexture(256, 192);
  const drawScreen = (on: boolean) => {
    const c = scr.ctx;
    c.fillStyle = '#0a111d';
    c.fillRect(0, 0, 256, 192);
    c.font = `600 22px ${MONO}`;
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillStyle = '#8fe9ff';
    c.fillText('>>> snake.play()', 16, 28);
    c.fillStyle = '#6b7f99';
    c.fillText('score = 0', 16, 64);
    if (on) {
      c.fillStyle = '#ffb02e';
      c.fillText('press start_', 16, 134);
    }
    scr.tex.needsUpdate = true;
  };
  drawScreen(true);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.56, 4, 3), new THREE.MeshBasicMaterial({ map: scr.tex }));
  screen.position.set(0, 1.46, 0.203);
  screen.rotation.x = -0.12;
  g.add(screen);
  box(1.0, 0.24, 0.52, body, 0, 2.02, -0.04, g);
  const mq = canvasTexture(512, 120, (x, w, h) => {
    x.fillStyle = '#0c1220';
    x.fillRect(0, 0, w, h);
    x.fillStyle = hexCss(trim);
    x.font = `700 54px ${MONO}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('PYTHON', w / 2, h / 2 + 4);
  });
  const mqm = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.2), new THREE.MeshBasicMaterial({ map: mq.tex }));
  mqm.position.set(0, 2.02, 0.222);
  g.add(mqm);
  [-1, 1].forEach((s) => {
    box(0.02, 2.0, 0.02, basic(trim), s * 0.505, 1.1, 0.4, g);
    box(0.02, 0.2, 0.55, basic(trim), s * 0.505, 2.02, -0.04, g);
  });
  cyl(0.04, 0.05, 0.02, std(0x222222), -0.22, 1.045, 0.5, g);
  cyl(0.012, 0.012, 0.1, std(0xcccccc, 0.3, 0.6), -0.22, 1.1, 0.5, g);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), std(0xff5a5a, 0.3));
  ball.position.set(-0.22, 1.17, 0.5);
  g.add(ball);
  [0xffb02e, 0x8fe9ff, 0xff8a8a].forEach((b, i) => {
    cyl(0.03, 0.03, 0.015, new THREE.MeshStandardMaterial({ color: b, emissive: b, emissiveIntensity: 0.6 }), 0.05 + i * 0.13, 1.045, 0.5, g).rotation.x = -0.35;
  });
  box(0.3, 0.2, 0.02, basic(0x0c1220), 0, 0.5, 0.43, g);
  box(0.26, 0.05, 0.022, basic(trim), 0, 0.54, 0.432, g);
  return { group: g, setScreen: drawScreen, setTheme() {} };
}
