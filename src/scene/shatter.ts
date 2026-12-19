/**
 * Efek "dunia pecah": setiap segitiga, ruas garis, atau titik sebuah modul terbang menjauh sambil berputar
 * dan mengecil saat uShatter naik dari 0 ke 1. Seluruhnya dihitung di GPU lewat satu uniform per modul.
 * Cara kerja: geometri dijadikan non-indexed, tiap primitif diberi pusat (aCenter), arah acak (aDir),
 * dan kecepatan putar (aRot). Material bawaan three.js disuntik lewat onBeforeCompile.
 */
import * as THREE from 'three';
import { rng } from './util';

export interface ShatterUniforms {
  uShatter: { value: number };
  uAmp: { value: number };
}

export function createShatter(amp = 3.2): ShatterUniforms {
  return { uShatter: { value: 0 }, uAmp: { value: amp } };
}

/** Deklarasi dan badan GLSL; dipakai juga oleh ShaderMaterial kustom (titik saraf). */
export const SHATTER_DECL = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aDir;
attribute float aRot;
uniform float uShatter;
uniform float uAmp;
`;

export const SHATTER_BODY = /* glsl */ `
if (uShatter > 0.0005) {
  vec3 sd = aDir;
  float sr = aRot;
  #ifdef USE_INSTANCING
    float hh = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    sd = normalize(sd + vec3(hh - 0.5, fract(hh * 7.3) - 0.5, fract(hh * 3.1) - 0.5));
    sr = fract(sr + hh);
  #endif
  vec3 sq = transformed - aCenter;
  float sang = uShatter * (sr - 0.5) * 9.0;
  vec3 sax = normalize(cross(sd, vec3(0.267, 0.802, 0.534)) + vec3(0.0001));
  float sc = cos(sang);
  float ss = sin(sang);
  sq = sq * sc + cross(sax, sq) * ss + sax * dot(sax, sq) * (1.0 - sc);
  float shrink = 1.0 - smoothstep(0.35, 1.0, uShatter);
  transformed = aCenter + sq * shrink + sd * (uShatter * uAmp * (0.5 + sr));
}
`;

type Kind = 'tri' | 'seg' | 'pt';

function prepare(geo: THREE.BufferGeometry, kind: Kind, seed: number): THREE.BufferGeometry {
  const g = kind === 'pt' ? geo.clone() : geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const n = pos.count;
  const group = kind === 'tri' ? 3 : kind === 'seg' ? 2 : 1;
  const center = new Float32Array(n * 3);
  const dir = new Float32Array(n * 3);
  const rot = new Float32Array(n);
  const r = rng(seed * 7919 + 13);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i += group) {
    const c = new THREE.Vector3();
    const cnt = Math.min(group, n - i);
    for (let j = 0; j < cnt; j++) c.add(v.fromBufferAttribute(pos, i + j));
    c.divideScalar(cnt);
    // arah acak dengan kecenderungan ke +z (menuju kamera) supaya pecahan "menyembur" ke penonton
    const d = new THREE.Vector3(r() - 0.5, r() - 0.5, r() * 0.9 - 0.15).normalize().multiplyScalar(0.55 + r() * 0.8);
    const spin = r();
    for (let j = 0; j < cnt; j++) {
      center.set([c.x, c.y, c.z], (i + j) * 3);
      dir.set([d.x, d.y, d.z], (i + j) * 3);
      rot[i + j] = spin;
    }
  }
  g.setAttribute('aCenter', new THREE.BufferAttribute(center, 3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  g.setAttribute('aRot', new THREE.BufferAttribute(rot, 1));
  return g;
}

const patched = new WeakSet<THREE.Material>();

function patchMaterial(mat: THREE.Material, sh: ShatterUniforms): void {
  if (patched.has(mat)) return;
  patched.add(mat);
  const sm = mat as THREE.ShaderMaterial;
  if (sm.isShaderMaterial && sm.uniforms && 'uShatter' in sm.uniforms) {
    sm.uniforms.uShatter = sh.uShatter;
    sm.uniforms.uAmp = sh.uAmp;
    return;
  }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uShatter = sh.uShatter;
    shader.uniforms.uAmp = sh.uAmp;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SHATTER_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SHATTER_BODY}`);
  };
  mat.customProgramCacheKey = () => 'shatter-v1';
}

/** Jadikan seluruh Mesh, Line, dan Points di bawah root dapat pecah. Sprite dilewati (ia memudar lewat skala). */
export function attachShatter(root: THREE.Object3D, sh: ShatterUniforms, seed = 1): void {
  let n = seed;
  root.traverse((obj) => {
    const o = obj as THREE.Mesh & THREE.Line & THREE.Points;
    let kind: Kind | null = null;
    if (o.isMesh) kind = 'tri';
    else if ((o as unknown as THREE.LineSegments).isLineSegments) kind = 'seg';
    else if (o.isLine || o.isPoints) kind = 'pt';
    if (!kind || !o.geometry) return;
    // ShaderMaterial yang sudah menyiapkan atribut sendiri (aCenter) tidak diproses ulang
    if (o.geometry.getAttribute('aCenter')) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => patchMaterial(m, sh));
      o.frustumCulled = false;
      return;
    }
    o.geometry = prepare(o.geometry, kind, n++);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => patchMaterial(m, sh));
    o.frustumCulled = false;
  });
}
