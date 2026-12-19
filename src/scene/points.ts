import * as THREE from 'three';
import { SHATTER_BODY, SHATTER_DECL } from './shatter';
import { glowTexture, rng } from './util';
import type { Palette } from './palette';

/** Material titik dengan ukuran per titik, warna per titik, kerlip, dan dukungan pecah. Ukuran dalam satuan dunia. */
export function createPointsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 600 },
      uTw: { value: 1 },
      uMap: { value: glowTexture() },
      uAlpha: { value: 1 },
      uLight: { value: 0 },
      uInk: { value: new THREE.Color(0x1b2a45) },
      uShatter: { value: 0 },
      uAmp: { value: 3.2 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uScale;
      uniform float uTw;
      varying vec3 vC;
      ${SHATTER_DECL}
      void main() {
        vC = aColor;
        vec3 transformed = position;
        ${SHATTER_BODY}
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        float tw = 1.0 - uTw * 0.3 * (0.5 + 0.5 * sin(uTime * 1.6 + aPhase * 6.2831));
        gl_PointSize = min(72.0, aSize * uScale * tw / max(0.1, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAlpha;
      uniform float uLight;
      uniform vec3 uInk;
      varying vec3 vC;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        vec3 c = mix(vC, uInk, uLight);
        gl_FragColor = vec4(c, t.a * uAlpha * mix(1.0, 0.85, uLight));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function pointsGeometry(pos: Float32Array, col: Float32Array, size: Float32Array, phase: Float32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  return g;
}

export interface StarsOptions {
  count: number;
  radius: number;
  inner: number;
  colors: number[];
  size: [number, number];
  seed: number;
}

export function createStars(o: StarsOptions): { points: THREE.Points; material: THREE.ShaderMaterial } {
  const r = rng(o.seed);
  const n = o.count;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const ph = new Float32Array(n);
  const cs = o.colors.map((h) => new THREE.Color(h));
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1;
    const a = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const rad = o.inner + (o.radius - o.inner) * Math.pow(r(), 0.6);
    pos.set([Math.cos(a) * s * rad, u * rad, Math.sin(a) * s * rad], i * 3);
    const c = cs[Math.floor(r() * cs.length)] as THREE.Color;
    const b = 0.35 + r() * 0.65;
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
    size[i] = o.size[0] + r() * (o.size[1] - o.size[0]);
    ph[i] = r();
  }
  const material = createPointsMaterial();
  const points = new THREE.Points(pointsGeometry(pos, col, size, ph), material);
  points.frustumCulled = false;
  return { points, material };
}

/** Pembantu: terapkan tema ke material titik. */
export function themePoints(m: THREE.ShaderMaterial, p: Palette): void {
  m.uniforms.uLight!.value = p.dark ? 0 : 1;
  (m.uniforms.uInk!.value as THREE.Color).setHex(p.ink);
  m.blending = p.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
}
