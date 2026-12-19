import * as THREE from 'three';
import { createPointsMaterial, pointsGeometry, themePoints } from './points';
import { rng } from './util';
import type { Palette } from './palette';

export interface NeuralOptions {
  layers: number[];
  gap: number;
  radius: number;
  nodeSize: number;
  edges: number;
  pulses: number;
  edgeOpacity: number;
  seed: number;
  jitter: number;
  zJitter: number;
}

interface Node {
  p: THREE.Vector3;
  layer: number;
  out: Edge[];
}
interface Edge {
  a: Node;
  b: Node;
}

export interface NeuralNet {
  group: THREE.Group;
  materials: THREE.ShaderMaterial[];
  update(dt: number, mo: number): void;
  setTheme(p: Palette): void;
}

/** Jaringan saraf berlapis: simpul, ruas, dan denyut yang berpindah dari simpul ke simpul. */
export function createNeural(o: NeuralOptions, pal: Palette): NeuralNet {
  const r = rng(o.seed);
  const layersNodes: Node[][] = [];
  const nodes: Node[] = [];
  o.layers.forEach((cnt, li) => {
    const rad = o.radius * (0.78 + 0.22 * Math.sin(li * 1.3 + 0.5));
    const arr: Node[] = [];
    for (let j = 0; j < cnt; j++) {
      const a = j * 2.39996 + li * 0.7;
      const rr = rad * Math.sqrt((j + 0.5) / cnt);
      const nd: Node = {
        p: new THREE.Vector3(Math.cos(a) * rr + (r() - 0.5) * o.jitter, Math.sin(a) * rr + (r() - 0.5) * o.jitter, -li * o.gap + (r() - 0.5) * o.zJitter),
        layer: li,
        out: [],
      };
      nodes.push(nd);
      arr.push(nd);
    }
    layersNodes.push(arr);
  });
  const edges: Edge[] = [];
  for (let li = 0; li < layersNodes.length - 1; li++) {
    for (const a of layersNodes[li] as Node[]) {
      const next = [...(layersNodes[li + 1] as Node[])].sort((m, n) => m.p.distanceToSquared(a.p) - n.p.distanceToSquared(a.p));
      for (const b of next.slice(0, o.edges)) {
        const e = { a, b };
        edges.push(e);
        a.out.push(e);
      }
    }
  }
  const nL = layersNodes.length - 1 || 1;

  const lp = new Float32Array(edges.length * 6);
  edges.forEach((e, i) => lp.set([e.a.p.x, e.a.p.y, e.a.p.z, e.b.p.x, e.b.p.y, e.b.p.z], i * 6));
  const lc = new Float32Array(edges.length * 6);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: o.edgeOpacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const lines = new THREE.LineSegments(lg, lineMat);

  const n = nodes.length;
  const pos = new Float32Array(n * 3);
  nodes.forEach((nd, i) => pos.set([nd.p.x, nd.p.y, nd.p.z], i * 3));
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const ph = new Float32Array(n);
  nodes.forEach((nd, i) => {
    const last = nd.layer === layersNodes.length - 1;
    size[i] = o.nodeSize * (last ? 1.9 : 0.7 + r() * 0.8);
    ph[i] = r();
  });
  const nodeMat = createPointsMaterial();
  const pts = new THREE.Points(pointsGeometry(pos, col, size, ph), nodeMat);
  pts.frustumCulled = false;

  const np = o.pulses;
  const pp = new Float32Array(np * 3);
  const pc = new Float32Array(np * 3);
  const pulseMat = createPointsMaterial();
  const pg = pointsGeometry(pp, pc, new Float32Array(np).fill(o.nodeSize * 0.6), new Float32Array(np));
  const pm = new THREE.Points(pg, pulseMat);
  pm.frustumCulled = false;
  const pulses = Array.from({ length: np }, () => ({ e: edges[Math.floor(r() * edges.length)] as Edge, t: r(), v: 0.18 + r() * 0.22 }));
  const place = () => {
    pulses.forEach((q, i) => {
      const a = q.e.a.p;
      const b = q.e.b.p;
      pp.set([a.x + (b.x - a.x) * q.t, a.y + (b.y - a.y) * q.t, a.z + (b.z - a.z) * q.t], i * 3);
    });
    (pg.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  };
  place();

  const c0 = new THREE.Color();
  const c1 = new THREE.Color();
  const cOut = new THREE.Color();
  const tmp = new THREE.Color();
  const recolor = (p: Palette) => {
    c0.setHex(p.ice);
    c1.setHex(p.amber);
    cOut.setHex(p.amber);
    edges.forEach((e, i) => {
      tmp.copy(c0).lerp(c1, e.a.layer / nL);
      lc.set([tmp.r, tmp.g, tmp.b], i * 6);
      tmp.copy(c0).lerp(c1, e.b.layer / nL);
      lc.set([tmp.r, tmp.g, tmp.b], i * 6 + 3);
    });
    (lg.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    nodes.forEach((nd, i) => {
      const last = nd.layer === layersNodes.length - 1;
      tmp.copy(last ? cOut : c0.clone().lerp(c1, nd.layer / nL));
      col.set([tmp.r, tmp.g, tmp.b], i * 3);
    });
    (pts.geometry.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    tmp.setHex(p.dark ? 0xffffff : p.ink);
    for (let i = 0; i < np; i++) pc.set([tmp.r, tmp.g, tmp.b], i * 3);
    (pg.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
  };
  recolor(pal);

  const group = new THREE.Group();
  group.add(lines, pts, pm);
  const materials = [nodeMat, pulseMat];
  const api: NeuralNet = {
    group,
    materials,
    update(dt, mo) {
      if (mo <= 0 || !np) return;
      for (const q of pulses) {
        q.t += dt * q.v * (0.5 + mo * 1.6);
        if (q.t >= 1) {
          q.e = q.e.b.out.length ? (q.e.b.out[Math.floor(Math.random() * q.e.b.out.length)] as Edge) : (edges[Math.floor(Math.random() * edges.length)] as Edge);
          q.t = 0;
        }
      }
      place();
    },
    setTheme(p) {
      recolor(p);
      materials.forEach((m) => themePoints(m, p));
      lineMat.blending = p.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      lineMat.opacity = Math.min(1, o.edgeOpacity * p.weight);
    },
  };
  api.setTheme(pal);
  return api;
}
