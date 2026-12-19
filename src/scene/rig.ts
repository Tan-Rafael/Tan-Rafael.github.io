import * as THREE from 'three';
import { RM, ringAngle } from './modules';

export interface RigKey {
  s: number;
  pos: [number, number, number];
  look: [number, number, number];
}

/** Titik kunci kamera: berayun mengelilingi cincin; di ponsel modul berada di sepertiga atas layar. */
export function buildKeys(mobile: boolean): RigKey[] {
  const ys = [2.0, 1.5, 1.7, 2.5, 1.4, 0.8, 1.6, 1.2, 2.2];
  const ly = [0, 0.2, 0.3, -0.1, 0.2, 0.5, 0.0, 0.3, 0.6];
  const keys: RigKey[] = [mobile ? { s: 0, pos: [0, 3.0, 24], look: [0, -3.4, 0] } : { s: 0, pos: [0, 2.0, 15], look: [-3.0, 0, 0] }];
  for (let k = 1; k <= 8; k++) {
    const a = ringAngle(k);
    const sa = Math.sin(a);
    const co = Math.cos(a);
    const sd = k % 2 ? -1 : 1;
    const tx = k === 8 ? 0 : RM * sa;
    const tz = k === 8 ? 0 : RM * co;
    const rd = k === 8 ? 11 : RM + 8.5;
    const rm2 = k === 8 ? 14 : RM + 10.5;
    keys.push(
      mobile
        ? { s: k, pos: [rm2 * sa, 2.4, rm2 * co], look: [tx, -2.6, tz] }
        : { s: k, pos: [rd * sa, ys[k] as number, rd * co], look: [tx - sd * co * 2.9, ly[k] as number, tz + sd * sa * 2.9] },
    );
  }
  return keys;
}

/** Jalur kamera Hermite kubik melalui titik kunci; gerak tetap mulus di antara seksi. */
export function createRig(keys: RigKey[]) {
  const n = keys.length;
  const P = keys.map((k) => new THREE.Vector3().fromArray(k.pos));
  const L = keys.map((k) => new THREE.Vector3().fromArray(k.look));
  const MP: THREE.Vector3[] = [];
  const ML: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const ds = (keys[b] as RigKey).s - (keys[a] as RigKey).s || 1;
    MP.push((P[b] as THREE.Vector3).clone().sub(P[a] as THREE.Vector3).divideScalar(ds));
    ML.push((L[b] as THREE.Vector3).clone().sub(L[a] as THREE.Vector3).divideScalar(ds));
  }
  const tp = new THREE.Vector3();
  const tl = new THREE.Vector3();
  const sa = new THREE.Vector3();
  const sb = new THREE.Vector3();
  const herm = (a: THREE.Vector3, b: THREE.Vector3, ma: THREE.Vector3, mb: THREE.Vector3, u: number, out: THREE.Vector3) => {
    const u2 = u * u;
    const u3 = u2 * u;
    out.set(0, 0, 0).addScaledVector(a, 2 * u3 - 3 * u2 + 1).addScaledVector(ma, u3 - 2 * u2 + u).addScaledVector(b, -2 * u3 + 3 * u2).addScaledVector(mb, u3 - u2);
  };
  return {
    at(s: number): { pos: THREE.Vector3; look: THREE.Vector3 } {
      const first = keys[0] as RigKey;
      const last = keys[n - 1] as RigKey;
      if (s <= first.s) return { pos: tp.copy(P[0] as THREE.Vector3), look: tl.copy(L[0] as THREE.Vector3) };
      if (s >= last.s) return { pos: tp.copy(P[n - 1] as THREE.Vector3), look: tl.copy(L[n - 1] as THREE.Vector3) };
      let i = 0;
      while (i < n - 2 && s > (keys[i + 1] as RigKey).s) i++;
      const ds = (keys[i + 1] as RigKey).s - (keys[i] as RigKey).s;
      const u = (s - (keys[i] as RigKey).s) / ds;
      sa.copy(MP[i] as THREE.Vector3).multiplyScalar(ds);
      sb.copy(MP[i + 1] as THREE.Vector3).multiplyScalar(ds);
      herm(P[i] as THREE.Vector3, P[i + 1] as THREE.Vector3, sa, sb, u, tp);
      sa.copy(ML[i] as THREE.Vector3).multiplyScalar(ds);
      sb.copy(ML[i + 1] as THREE.Vector3).multiplyScalar(ds);
      herm(L[i] as THREE.Vector3, L[i + 1] as THREE.Vector3, sa, sb, u, tl);
      return { pos: tp, look: tl };
    },
  };
}
