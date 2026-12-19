/**
 * Dunia scene: inti AI berbingkai kawat di tengah, satu modul per dimensi di atas cincin orbit.
 * Setiap modul dibangun dari primitif, dapat "pecah" (lihat shatter.ts), dan mengikuti tema gelap/terang.
 */
import * as THREE from 'three';
import { CODE_LINES, ORBIT_SNIPPETS } from './code';
import { createNeural } from './neural';
import { createCodePanel, type CodePanel } from './panels';
import { createStars, themePoints } from './points';
import { basic, createArcade, createCassette, createDesk, createLabel, halo, std, type Cassette } from './props';
import { attachShatter, createShatter, type ShatterUniforms } from './shatter';
import type { Palette } from './palette';
import type { SceneData } from './types';
import { clamp01, disposeTree, glowTexture, lerp, rng, smoothstep } from './util';

export const RM = 8;
export const ringAngle = (k: number): number => 0.62 * k;

export interface FrameCtx {
  dt: number;
  t: number;
  mo: number;
  s: number;
  camera: THREE.PerspectiveCamera;
  mobile: boolean;
}

interface Mod {
  k: number;
  holder: THREE.Group;
  shatter: ShatterUniforms;
  sprites: THREE.Sprite[];
  update?: (dt: number, t: number, mo: number) => void;
}

export interface World {
  root: THREE.Group;
  /** Material titik yang perlu uTime dan uScale dari engine. */
  pointMaterials: THREE.ShaderMaterial[];
  pickables(): THREE.Object3D[];
  /** Objek yang posisinya menjadi jangkar laser untuk dimensi k. */
  anchor(k: number): THREE.Object3D;
  update(c: FrameCtx): void;
  setTheme(p: Palette): void;
  setData(d: Partial<SceneData>): void;
  dispose(): void;
}

type Status = 'done' | 'now' | 'next' | 'later';
const statusColor = (s: Status, p: Palette): number =>
  s === 'done' ? (p.dark ? 0xa8f0c6 : 0x1b7f55) : s === 'now' ? p.amber : s === 'next' ? p.ice : p.dark ? 0x55687f : 0x8a97ad;

const ACCENTS = [0xffb02e, 0x8fe9ff, 0xff8a8a, 0xa8f0c6];

export function createWorld(init: { pal: Palette; tier: 'high' | 'low'; mobile: boolean; data: SceneData }): World {
  let pal = init.pal;
  const hi = init.tier === 'high';
  const root = new THREE.Group();
  const themers: Array<(p: Palette) => void> = [];
  const pointMats: THREE.ShaderMaterial[] = [];
  const onTheme = (fn: (p: Palette) => void) => themers.push(fn);

  /* cahaya */
  const amb = new THREE.AmbientLight(0xa9bbd8, 0.9 * Math.PI);
  const dl = new THREE.DirectionalLight(0xfff0d8, 0.8 * Math.PI);
  dl.position.set(4, 7, 6);
  const follow = new THREE.PointLight(pal.amber, 1.3 * Math.PI * 4, 24, 2);
  root.add(amb, dl, follow);
  onTheme((p) => {
    follow.color.setHex(p.amber);
    amb.intensity = (p.dark ? 0.9 : 1.5) * Math.PI;
  });

  /* bintang */
  const stars = createStars({ count: hi ? 900 : 360, radius: 46, inner: 13, colors: [0xdfeaff, pal.ice, pal.amber], size: [0.14, 0.5], seed: 8 });
  root.add(stars.points);
  pointMats.push(stars.material);
  onTheme((p) => themePoints(stars.material, p));

  /* cincin orbit */
  const ringMats: THREE.MeshBasicMaterial[] = [];
  const ring = (r: number, o: number, rx = 0, rz = 0) => {
    const mat = new THREE.MeshBasicMaterial({ color: pal.line, transparent: true, opacity: o });
    mat.userData.o = o;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.007, 4, 200), mat);
    m.rotation.set(Math.PI / 2 + rx, 0, rz);
    root.add(m);
    ringMats.push(mat);
  };
  ring(RM, 0.5);
  ring(5.4, 0.32, 0.35, 0.2);
  ring(11.5, 0.24, -0.2, 0.1);
  onTheme((p) =>
    ringMats.forEach((m) => {
      m.color.setHex(p.line);
      m.opacity = Math.min(1, (m.userData.o as number) * p.weight * (p.dark ? 1 : 0.8));
    }),
  );

  /* latar per dimensi: gumpalan cahaya jauh yang memberi tiap dimensi warna sendiri */
  const nebulae: THREE.Sprite[] = [];
  for (let k = 0; k <= 8; k++) {
    const a = ringAngle(k);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: k % 2 ? pal.ice : pal.amber, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    sp.position.set(34 * Math.sin(a + 0.25), ((k * 37) % 9) - 3, 34 * Math.cos(a + 0.25));
    sp.scale.setScalar(46);
    sp.userData.k = k;
    root.add(sp);
    nebulae.push(sp);
  }
  onTheme((p) =>
    nebulae.forEach((n) => {
      const m = n.material as THREE.SpriteMaterial;
      m.color.setHex((n.userData.k as number) % 2 ? p.ice : p.amber);
      m.blending = p.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    }),
  );

  /* inti: cangkang kawat, kisi saraf, halo, label (logo) */
  const core = new THREE.Group();
  const shellMat = new THREE.MeshBasicMaterial({ color: pal.line, wireframe: true, transparent: true, opacity: 0.28 });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 1), shellMat);
  core.add(shell);
  const inner = createNeural({ layers: [3, 5, 6, 5, 3], gap: 0.8, radius: 1.2, nodeSize: 0.3, edges: 3, pulses: hi ? 30 : 14, edgeOpacity: 0.55, seed: 2, jitter: 0.2, zJitter: 0.1 }, pal);
  inner.group.position.z = 1.6;
  core.add(inner.group);
  pointMats.push(...inner.materials);
  const coreHalo = halo(pal.amber, 8, 0.3);
  core.add(coreHalo);
  const coreLabel = createLabel(init.data.coreLabel, pal.amber, 9);
  core.add(coreLabel.sprite);
  root.add(core);
  onTheme((p) => {
    shellMat.color.setHex(p.line);
    shellMat.opacity = 0.28 * Math.min(1.6, p.weight);
    inner.setTheme(p);
    (coreHalo.material as THREE.SpriteMaterial).color.setHex(p.amber);
    (coreHalo.material as THREE.SpriteMaterial).blending = p.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    (coreHalo.material as THREE.SpriteMaterial).opacity = p.dark ? 0.3 : 0.16;
    coreLabel.redraw(coreLabelText, p.amber);
  });
  let coreLabelText = init.data.coreLabel;

  /* hero: tiga jendela kode kecil mengorbit inti */
  const orb = ORBIT_SNIPPETS.map((lines, i) => {
    const cp = createCodePanel({ w: 2.3, h: 1.4, px: hi ? 640 : 384, lines, accent: i % 2 ? 'ice' : 'amber', title: ['model.py', 'train.py', 'repl'][i] as string, typing: false }, pal);
    cp.group.userData = { ang: i * 2.094, rad: 5.2 + i * 0.5, y: [0.6, -0.9, 1.5][i] };
    root.add(cp.group);
    onTheme((p) => cp.setTheme(p));
    return cp;
  });

  /* modul di atas cincin, menghadap keluar ke kamera */
  const mods: Mod[] = [];
  const panels: CodePanel[] = [];
  function addMod(k: number, obj: THREE.Object3D, y = 0, update?: Mod['update']): Mod {
    const holder = new THREE.Group();
    const a = ringAngle(k);
    holder.position.set(RM * Math.sin(a), y, RM * Math.cos(a));
    holder.rotation.y = a;
    holder.add(obj);
    root.add(holder);
    const shatter = createShatter(3.2);
    attachShatter(obj, shatter, k * 101);
    const sprites: THREE.Sprite[] = [];
    obj.traverse((o) => {
      if ((o as THREE.Sprite).isSprite) sprites.push(o as THREE.Sprite);
    });
    const m: Mod = { k, holder, shatter, sprites, update };
    mods.push(m);
    return m;
  }

  /* k1 tentang: meja kerja di atas pelat melayang */
  const code = createCodePanel({ w: 3.6, h: 2.2, px: hi ? 1024 : 640, lines: CODE_LINES, accent: 'amber', title: 'neural.py', typing: true }, pal);
  panels.push(code);
  onTheme((p) => code.setTheme(p));
  const desk = createDesk(code.tex);
  desk.group.scale.setScalar(0.85);
  desk.group.position.y = -1.2;
  const plateMat = std(0x131c2b, 0.5, 0.4);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.0, 0.12, 40), plateMat);
  plate.position.y = -1.3;
  const plateRingMat = basic(pal.amber);
  const plateRing = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.025, 6, 64), plateRingMat);
  plateRing.rotation.x = Math.PI / 2;
  plateRing.position.y = -1.24;
  const g1 = new THREE.Group();
  g1.add(plate, plateRing, desk.group);
  onTheme((p) => {
    plateMat.color.setHex(p.dark ? 0x131c2b : 0xc9d3e2);
    plateRingMat.color.setHex(p.amber);
  });
  addMod(1, g1);

  /* k2 skill: kode besar dengan nama bahasa di atasnya */
  const g2 = new THREE.Group();
  const bigCode = createCodePanel({ w: 3.6, h: 2.2, px: hi ? 1024 : 640, lines: CODE_LINES, accent: 'amber', title: 'neural.py', typing: true }, pal);
  panels.push(bigCode);
  onTheme((p) => bigCode.setTheme(p));
  bigCode.group.position.y = 0.2;
  g2.add(bigCode.group);
  const h2 = halo(pal.amber, 7, 0.22);
  h2.position.set(0, 0.2, -0.6);
  g2.add(h2);
  const langLabel = createLabel(init.data.language, pal.amber, 4.4);
  langLabel.sprite.position.set(0, 2.0, 0);
  g2.add(langLabel.sprite);
  let langText = init.data.language;
  onTheme((p) => {
    langLabel.redraw(langText, p.amber);
    (h2.material as THREE.SpriteMaterial).color.setHex(p.amber);
    (h2.material as THREE.SpriteMaterial).blending = p.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    (h2.material as THREE.SpriteMaterial).opacity = p.dark ? 0.22 : 0.1;
  });
  addMod(2, g2, 0, (dt, _t, mo) => {
    bigCode.update(dt, mo);
    code.update(dt, mo);
  });

  /* k3 proyek: empat kaset yang bisa diklik */
  const g3 = new THREE.Group();
  const tapes: Cassette[] = ACCENTS.map((c, i) => {
    const cs = createCassette(c);
    cs.group.position.set((i % 2) * 1.35 - 0.68, 0.55 - Math.floor(i / 2) * 0.95, ((i + 1) % 2) * 0.25);
    cs.group.rotation.set(-0.06 * i, i % 2 ? -0.12 : 0.12, 0.05 * (i - 1.5));
    g3.add(cs.group);
    return cs;
  });
  g3.scale.setScalar(1.4);
  addMod(3, g3, 0, (dt, _t, mo) => tapes.forEach((c) => c.update(dt, mo)));

  /* k4 GitHub: kota batang aktivitas 12 minggu x 7 hari */
  const NB = 84;
  const barMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1, emissive: 0x1a1206 });
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1, 0.2), barMat, NB);
  bars.frustumCulled = false;
  const g4 = new THREE.Group();
  const g4i = new THREE.Group();
  g4i.add(bars);
  const pl4Mat = std(0x131c2b, 0.5, 0.4);
  const pl4 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 2.3), pl4Mat);
  pl4.position.y = -0.04;
  g4i.add(pl4);
  g4i.rotation.y = -0.4;
  g4i.position.y = -0.2;
  g4.add(g4i);
  g4.scale.setScalar(1.1);
  let activity: number[] | null = init.data.activity;
  const mx = new THREE.Matrix4();
  const cc = new THREE.Color();
  const ca = new THREE.Color();
  const RAMP_AT = [0, 0.45, 0.8, 1];
  function ramp(v: number): THREE.Color {
    const stops = pal.dark ? [0x35607d, pal.ice, 0xffe3ad, pal.amber] : [0x9fb4cc, pal.ice, 0xe8b25c, pal.amber];
    let i = 0;
    while (i < RAMP_AT.length - 2 && v > (RAMP_AT[i + 1] as number)) i++;
    const a = RAMP_AT[i] as number;
    const b = RAMP_AT[i + 1] as number;
    return cc.setHex(stops[i] as number).lerp(ca.setHex(stops[i + 1] as number), clamp01((v - a) / (b - a)));
  }
  function paintBars() {
    for (let i = 0; i < NB; i++) {
      const v = activity ? clamp01(activity[i] ?? 0) : 0;
      const h = activity ? 0.1 + Math.pow(v, 0.8) * 1.9 : 0.06;
      mx.makeScale(1, h, 1);
      mx.setPosition((Math.floor(i / 7) - 5.5) * 0.28, h / 2, ((i % 7) - 3) * 0.28);
      bars.setMatrixAt(i, mx);
      bars.setColorAt(i, ramp(v));
    }
    bars.instanceMatrix.needsUpdate = true;
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
  }
  paintBars();
  onTheme((p) => {
    pl4Mat.color.setHex(p.dark ? 0x131c2b : 0xc9d3e2);
    barMat.emissive.setHex(p.dark ? 0x1a1206 : 0x000000);
    paintBars();
  });
  addMod(4, g4, -0.8);

  /* k5 roadmap: orbit berwarna status dengan satelit; tujuan di tengah */
  const g5 = new THREE.Group();
  const tilt = new THREE.Group();
  const orbits: Array<{ ring: THREE.Mesh; sat: THREE.Mesh; rad: number; ph: number; sp: number }> = [];
  for (let i = 0; i < 6; i++) {
    const rad = 0.8 + i * 0.5;
    const rm = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.02, 6, 80), new THREE.MeshBasicMaterial({ color: pal.ice, transparent: true, opacity: 0.95 }));
    rm.rotation.x = Math.PI / 2;
    tilt.add(rm);
    const sat = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), basic(pal.ice));
    tilt.add(sat);
    orbits.push({ ring: rm, sat, rad, ph: i * 1.26, sp: 0.9 - i * 0.1 });
  }
  const h5 = halo(pal.amber, 1.8, 0.9);
  tilt.add(h5);
  tilt.rotation.x = 0.4;
  g5.add(tilt);
  const goalLabel = createLabel(init.data.coreLabel, pal.amber, 4.2);
  goalLabel.sprite.position.set(0, 2.3, 0);
  g5.add(goalLabel.sprite);
  g5.scale.setScalar(1.2);
  let roadmap: Status[] = init.data.roadmap;
  function paintRoadmap() {
    orbits.forEach((o, i) => {
      const st = roadmap[i];
      o.ring.visible = o.sat.visible = st !== undefined;
      if (!st) return;
      const col = statusColor(st, pal);
      const rmat = o.ring.material as THREE.MeshBasicMaterial;
      rmat.color.setHex(col);
      rmat.opacity = st === 'later' ? 0.6 : 0.95;
      (o.sat.material as THREE.MeshBasicMaterial).color.setHex(col);
      o.sat.scale.setScalar(st === 'now' ? 1.4 : 0.9);
    });
  }
  paintRoadmap();
  onTheme((p) => {
    paintRoadmap();
    (h5.material as THREE.SpriteMaterial).color.setHex(p.amber);
    (h5.material as THREE.SpriteMaterial).blending = p.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    (h5.material as THREE.SpriteMaterial).opacity = p.dark ? 0.9 : 0.5;
    goalLabel.redraw(coreLabelText, p.amber);
  });
  addMod(5, g5, 0, (_dt, t) => {
    orbits.forEach((o) => {
      const an = o.ph + t * o.sp;
      o.sat.position.set(Math.cos(an) * o.rad, 0, Math.sin(an) * o.rad);
    });
  });

  /* k6 arcade: kabinet kecil dengan prompt Python */
  const arcade = createArcade();
  arcade.group.scale.setScalar(1.5);
  arcade.group.position.y = -1.7;
  const g6 = new THREE.Group();
  g6.add(arcade.group);
  let blink = 0;
  let arOn = true;
  addMod(6, g6, 0, (dt, _t, mo) => {
    if (mo > 0) {
      blink += dt;
      if (blink > 0.6) {
        blink = 0;
        arOn = !arOn;
        arcade.setScreen(arOn);
      }
    } else if (!arOn) {
      arOn = true;
      arcade.setScreen(true);
    }
  });

  /* k7 perjalanan: git graph, satu cabang digabung kembali, commit di main */
  const g7 = new THREE.Group();
  const V = (x: number, y: number) => new THREE.Vector3(x, y, 0);
  const lineMats: THREE.LineBasicMaterial[] = [];
  const poly = (pts: THREE.Vector3[], op: number, key: 'line' | 'amber') => {
    const mat = new THREE.LineBasicMaterial({ color: pal.ice, transparent: true, opacity: op });
    mat.userData.key = key;
    lineMats.push(mat);
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  };
  g7.add(poly([V(0, -1.9), V(0, 1.9)], 0.8, 'line'));
  g7.add(poly(new THREE.CatmullRomCurve3([V(0, -1.0), V(0.9, -0.5), V(0.9, 0.5), V(0, 1.0)]).getPoints(30), 0.95, 'amber'));
  const nodeMats: Array<{ mat: THREE.MeshBasicMaterial; key: 'line' | 'amber' }> = [];
  (
    [
      [0, -1.5, 'line', 0.14],
      [0, -1.0, 'line', 0.12],
      [0, 0.0, 'line', 0.12],
      [0, 1.0, 'amber', 0.14],
      [0, 1.6, 'amber', 0.2],
      [0.9, -0.5, 'amber', 0.1],
      [0.9, 0.5, 'amber', 0.1],
    ] as const
  ).forEach(([x, y, key, r]) => {
    const mat = basic(pal.ice);
    nodeMats.push({ mat, key });
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
    s.position.set(x, y, 0);
    g7.add(s);
  });
  g7.scale.setScalar(1.3);
  g7.rotation.y = 0.3;
  onTheme((p) => {
    lineMats.forEach((m) => m.color.setHex(m.userData.key === 'amber' ? p.amber : p.line));
    nodeMats.forEach((n) => n.mat.color.setHex(n.key === 'amber' ? p.amber : p.ice));
  });
  addMod(7, g7);

  /* animasi dan pembaruan per frame */
  const tgt = new THREE.Vector3();
  const lp: Array<[number, number, number]> = [[0, 3.5, 6]];
  for (let q = 1; q <= 8; q++) lp.push(q === 8 ? [6 * Math.sin(ringAngle(8)), 3.5, 6 * Math.cos(ringAngle(8))] : [(RM + 3) * Math.sin(ringAngle(q)), 3.2, (RM + 3) * Math.cos(ringAngle(q))]);
  const fwd = new THREE.Vector3();
  const rgt = new THREE.Vector3();
  const upv = new THREE.Vector3();
  const anchorPt = new THREE.Vector3();
  const rn = rng(5);
  void rn;

  function update(c: FrameCtx) {
    const { dt, t, mo, s, camera } = c;
    core.rotation.y = t * 0.12;
    shell.rotation.x = t * 0.04;
    inner.update(dt, mo);

    /* logo/inti: di hero dan penutup berada di tengah; di antaranya menjadi pendamping kecil di ruang kosong layar */
    const w = smoothstep(0.15, 0.85, s) * (1 - smoothstep(7.15, 7.85, s));
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = 26;
    camera.getWorldDirection(fwd);
    rgt.crossVectors(fwd, camera.up).normalize();
    upv.crossVectors(rgt, fwd).normalize();
    const side = Math.cos(Math.PI * s); // +1 di dimensi genap (modul di kanan), -1 di ganjil
    const nx = 0.24 * side; // di atas modul (sisi lawan panel), cukup jauh dari panel lebar
    const ny = 0.8;
    anchorPt.copy(camera.position).addScaledVector(fwd, d).addScaledVector(rgt, nx * tanHalf * camera.aspect * d).addScaledVector(upv, ny * tanHalf * d);
    core.position.set(0, 0, 0).lerp(anchorPt, w);
    const small = (0.085 * tanHalf * d) / 2.3;
    const full = 1;
    const sc = lerp(full, c.mobile ? 0.0001 : small, w);
    core.scale.setScalar(Math.max(0.0001, sc));
    core.visible = sc > 0.002;
    const lblScale = lerp(1, 1.6, w);
    coreLabel.sprite.scale.set(coreLabel.width * lblScale, (coreLabel.width / 6) * lblScale, 1);
    coreLabel.sprite.position.y = lerp(3.5, -3.4, w);
    const nearGoal = 1 - smoothstep(0.35, 0.8, Math.abs(s - 5));
    coreLabel.sprite.material.opacity = Math.max(clamp01((s - 6.9) / 0.5) * (1 - w), smoothstep(0.55, 0.95, w)) * (1 - nearGoal);
    (coreHalo.material as THREE.SpriteMaterial).opacity = (pal.dark ? 0.3 : 0.16) * lerp(1, 1.6, w);

    /* hero: jendela kode mengorbit */
    const fo = clamp01((0.95 - s) / 0.5);
    orb.forEach((cp, i) => {
      const u = cp.group.userData as { ang: number; rad: number; y: number };
      const an = u.ang + t * (0.22 - i * 0.04);
      cp.group.position.set(Math.sin(an) * u.rad, u.y + Math.sin(t * 0.8 + i) * 0.12 * mo, Math.cos(an) * u.rad);
      cp.group.visible = fo > 0.01;
      cp.group.scale.setScalar(Math.max(0.001, fo));
      cp.group.lookAt(camera.position);
    });

    /* modul: jendela perakitan dan pecahan */
    for (const m of mods) {
      const dist = Math.abs(s - m.k);
      const sh = mo > 0 ? smoothstep(0.16, 0.6, dist) : dist < 0.5 ? 0 : 1;
      m.shatter.uShatter.value = sh;
      m.shatter.uAmp.value = 3.2 * (0.45 + 0.55 * mo);
      const vis = sh < 0.995 && dist < 0.8;
      m.holder.visible = vis;
      if (vis) {
        for (const sp of m.sprites) sp.material.opacity = 1 - smoothstep(0.1, 0.7, sh);
        m.update?.(dt, t, mo);
      }
    }
    for (const n of nebulae) {
      const dist = Math.abs(s - (n.userData.k as number));
      (n.material as THREE.SpriteMaterial).opacity = (pal.dark ? 0.16 : 0.09) * (1 - smoothstep(0.2, 1.3, dist));
    }

    const kk = Math.max(0, Math.min(8, Math.round(s)));
    const l = lp[kk] as [number, number, number];
    tgt.set(l[0], l[1], l[2]);
    follow.position.lerp(tgt, mo > 0 ? 0.1 : 1);
  }

  const world: World = {
    root,
    pointMaterials: pointMats,
    pickables: () => tapes.filter((c) => c.group.visible).map((c) => c.hit),
    anchor(k) {
      if (k <= 0 || k >= 8) return core;
      return (mods.find((m) => m.k === k) ?? mods[0]!).holder;
    },
    update,
    setTheme(p) {
      pal = p;
      themers.forEach((fn) => fn(p));
    },
    setData(d) {
      if (d.coreLabel !== undefined) {
        coreLabelText = d.coreLabel;
        coreLabel.redraw(coreLabelText, pal.amber);
        goalLabel.redraw(coreLabelText, pal.amber);
      }
      if (d.language !== undefined) {
        langText = d.language;
        langLabel.redraw(langText, pal.amber);
      }
      if (d.cassettes) {
        tapes.forEach((c, i) => {
          const info = d.cassettes?.[i];
          c.group.visible = !!info;
          if (info) c.setInfo(info.title, info.sub, info.id);
        });
      }
      if (d.activity !== undefined) {
        activity = d.activity;
        paintBars();
      }
      if (d.roadmap) {
        roadmap = d.roadmap;
        paintRoadmap();
      }
    },
    dispose() {
      disposeTree(root);
      panels.length = 0;
    },
  };
  world.setTheme(pal);
  world.setData(init.data);
  return world;
}
