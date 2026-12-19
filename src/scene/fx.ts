/**
 * Efek lompat dimensi yang menempel pada kamera:
 *  - NeuralTunnel: kamera terbang menembus jaringan saraf besar (lapisan simpul dan ruas yang melaju mendekat)
 *  - ShardDust: serpihan segitiga kaca yang berhamburan saat dunia pecah
 * Keduanya hanya terlihat di tengah transisi antar dimensi dan dihitung di GPU.
 */
import * as THREE from 'three';
import { rng } from './util';
import type { Palette } from './palette';

const COMMON_UNI = () => ({
  uShift: { value: 0 },
  uLen: { value: 60 },
  uAlpha: { value: 0 },
  uTime: { value: 0 },
  uLight: { value: 0 },
  uInk: { value: new THREE.Color(0x1b2a45) },
  uScale: { value: 600 },
});

export interface Fx {
  group: THREE.Group;
  /** t = 0..1 puncak di tengah transisi; shift = jarak terbang kumulatif. */
  update(args: { env: number; shift: number; time: number; mo: number; low: boolean }): void;
  setTheme(p: Palette): void;
  setScale(pxPerUnit: number): void;
  dispose(): void;
}

export function createFx(init: { pal: Palette; hi: boolean }): Fx {
  const group = new THREE.Group();
  const LEN = 60;
  const mats: THREE.ShaderMaterial[] = [];

  /* ---------- terowongan saraf ---------- */
  const L = init.hi ? 14 : 8;
  const N = init.hi ? 9 : 7;
  const r = rng(77);
  const nodes: Array<{ x: number; y: number; z: number; layer: number }> = [];
  const byLayer: Array<typeof nodes> = [];
  for (let li = 0; li < L; li++) {
    const arr: typeof nodes = [];
    for (let j = 0; j < N; j++) {
      const a = (j / N) * Math.PI * 2 + li * 0.55 + (r() - 0.5) * 0.4;
      const rad = 3.4 + r() * 6.5;
      const nd = { x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.72, z: -(li * (LEN / L)) - 1, layer: li };
      arr.push(nd);
      nodes.push(nd);
    }
    byLayer.push(arr);
  }
  const segPos: number[] = [];
  const segBase: number[] = [];
  const segSide: number[] = [];
  for (let li = 0; li < L; li++) {
    const next = byLayer[(li + 1) % L] as typeof nodes;
    for (const a of byLayer[li] as typeof nodes) {
      const near = [...next].sort((m, n) => Math.hypot(m.x - a.x, m.y - a.y) - Math.hypot(n.x - a.x, n.y - a.y)).slice(0, 2);
      for (const b of near) {
        // titik b memakai z lapisan berikutnya (li + 1) walau li + 1 melewati ujung; offset siklik dihitung dari titik a
        const bz = a.z - LEN / L;
        segPos.push(a.x, a.y, a.z, b.x, b.y, bz);
        segBase.push(a.z, a.z);
        segSide.push(0, 1);
      }
    }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(segPos, 3));
  lg.setAttribute('aBase', new THREE.Float32BufferAttribute(segBase, 1));
  lg.setAttribute('aSide', new THREE.Float32BufferAttribute(segSide, 1));
  const tunnelVert = /* glsl */ `
    attribute float aBase;
    attribute float aSide;
    uniform float uShift;
    uniform float uLen;
    varying float vFade;
    void main() {
      float off = mod(aBase + uShift, uLen) - aBase - uLen;
      vec3 p = position + vec3(0.0, 0.0, off);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      float dz = -mv.z;
      vFade = smoothstep(0.5, 6.0, dz) * (1.0 - smoothstep(uLen * 0.55, uLen * 0.95, dz));
      gl_Position = projectionMatrix * mv;
    }`;
  const lineMat = new THREE.ShaderMaterial({
    uniforms: { ...COMMON_UNI(), uColor: { value: new THREE.Color(init.pal.ice) } },
    vertexShader: tunnelVert,
    fragmentShader: /* glsl */ `
      uniform float uAlpha; uniform float uLight; uniform vec3 uInk; uniform vec3 uColor;
      varying float vFade;
      void main() {
        vec3 c = mix(uColor, uInk, uLight);
        gl_FragColor = vec4(c, uAlpha * vFade * mix(0.7, 0.55, uLight));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(lg, lineMat);
  lines.frustumCulled = false;
  mats.push(lineMat);

  const np = nodes.length;
  const pPos = new Float32Array(np * 3);
  const pBase = new Float32Array(np);
  const pSize = new Float32Array(np);
  nodes.forEach((nd, i) => {
    pPos.set([nd.x, nd.y, nd.z], i * 3);
    pBase[i] = nd.z;
    pSize[i] = 0.18 + r() * 0.3;
  });
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pg.setAttribute('aBase', new THREE.BufferAttribute(pBase, 1));
  pg.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  const ptsMat = new THREE.ShaderMaterial({
    uniforms: { ...COMMON_UNI(), uColor: { value: new THREE.Color(init.pal.amber) } },
    vertexShader: /* glsl */ `
      attribute float aBase; attribute float aSize;
      uniform float uShift; uniform float uLen; uniform float uScale;
      varying float vFade;
      void main() {
        float off = mod(aBase + uShift, uLen) - aBase - uLen;
        vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, 0.0, off), 1.0);
        float dz = -mv.z;
        vFade = smoothstep(0.5, 6.0, dz) * (1.0 - smoothstep(uLen * 0.55, uLen * 0.95, dz));
        gl_PointSize = min(64.0, aSize * uScale / max(0.1, dz));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha; uniform float uLight; uniform vec3 uInk; uniform vec3 uColor;
      varying float vFade;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float a = smoothstep(0.5, 0.0, length(q));
        vec3 c = mix(uColor, uInk, uLight);
        gl_FragColor = vec4(c, a * uAlpha * vFade);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(pg, ptsMat);
  pts.frustumCulled = false;
  mats.push(ptsMat);
  group.add(lines, pts);

  /* ---------- serpihan kaca ---------- */
  const ND = init.hi ? 400 : 180;
  const base = new THREE.InstancedBufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.62, 0, -0.55, -0.38, 0, 0.55, -0.38, 0], 3));
  base.setAttribute('aBary', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1], 3));
  const off = new Float32Array(ND * 3);
  const seed = new Float32Array(ND * 4);
  const size = new Float32Array(ND);
  for (let i = 0; i < ND; i++) {
    off.set([(r() - 0.5) * 32, (r() - 0.5) * 20, -r() * LEN], i * 3);
    seed.set([r(), r(), r(), r()], i * 4);
    size[i] = 0.22 + Math.pow(r(), 2.4) * 1.1;
  }
  base.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
  base.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  base.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
  base.instanceCount = ND;
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { ...COMMON_UNI(), uColorA: { value: new THREE.Color(init.pal.ice) }, uColorB: { value: new THREE.Color(init.pal.amber) } },
    vertexShader: /* glsl */ `
      attribute vec3 aBary; attribute vec3 aOff; attribute vec4 aSeed; attribute float aSize;
      uniform float uShift; uniform float uLen; uniform float uTime;
      varying vec3 vBary; varying float vFade; varying float vMix;
      mat3 rot(vec3 ax, float a) {
        float c = cos(a), s = sin(a);
        return mat3(c + ax.x*ax.x*(1.0-c), ax.x*ax.y*(1.0-c) + ax.z*s, ax.x*ax.z*(1.0-c) - ax.y*s,
                    ax.x*ax.y*(1.0-c) - ax.z*s, c + ax.y*ax.y*(1.0-c), ax.y*ax.z*(1.0-c) + ax.x*s,
                    ax.x*ax.z*(1.0-c) + ax.y*s, ax.y*ax.z*(1.0-c) - ax.x*s, c + ax.z*ax.z*(1.0-c));
      }
      void main() {
        vBary = aBary; vMix = aSeed.w;
        vec3 ax = normalize(aSeed.xyz - 0.5 + 0.001);
        vec3 p = rot(ax, uTime * (0.4 + aSeed.x) + aSeed.y * 6.28) * (position * aSize);
        float z = mod(aOff.z + uShift * (0.8 + aSeed.z * 0.6), uLen) - uLen;
        vec3 w = vec3(aOff.x * (1.0 + 0.012 * (-z)), aOff.y * (1.0 + 0.012 * (-z)), z) + p;
        vec4 mv = modelViewMatrix * vec4(w, 1.0);
        float dz = -mv.z;
        vFade = smoothstep(1.0, 5.0, dz) * (1.0 - smoothstep(uLen * 0.5, uLen * 0.95, dz));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha; uniform float uLight; uniform vec3 uInk; uniform vec3 uColorA; uniform vec3 uColorB;
      varying vec3 vBary; varying float vFade; varying float vMix;
      void main() {
        float e = min(min(vBary.x, vBary.y), vBary.z);
        float edge = smoothstep(0.1, 0.0, e);
        vec3 c = mix(mix(uColorA, uColorB, step(0.62, vMix)), uInk, uLight);
        float a = (0.1 + 0.8 * edge) * uAlpha * vFade;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Mesh(base, dustMat);
  dust.frustumCulled = false;
  mats.push(dustMat);
  group.add(dust);
  group.visible = false;

  return {
    group,
    update({ env, shift, time, mo, low }) {
      const a = env * mo;
      group.visible = a > 0.01;
      if (!group.visible) return;
      for (const m of mats) {
        m.uniforms.uShift!.value = shift;
        m.uniforms.uTime!.value = time;
        m.uniforms.uAlpha!.value = a;
        m.uniforms.uLen!.value = LEN;
      }
      base.instanceCount = low ? Math.floor(ND * 0.5) : ND;
    },
    setTheme(p) {
      const dark = p.dark ? 0 : 1;
      lineMat.uniforms.uColor!.value.setHex(p.ice);
      ptsMat.uniforms.uColor!.value.setHex(p.amber);
      dustMat.uniforms.uColorA!.value.setHex(p.ice);
      dustMat.uniforms.uColorB!.value.setHex(p.amber);
      for (const m of mats) {
        m.uniforms.uLight!.value = dark;
        (m.uniforms.uInk!.value as THREE.Color).setHex(p.ink);
        m.blending = p.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      }
    },
    setScale(px) {
      for (const m of mats) m.uniforms.uScale!.value = px;
    },
    dispose() {
      lg.dispose();
      pg.dispose();
      base.dispose();
      mats.forEach((m) => m.dispose());
    },
  };
}
