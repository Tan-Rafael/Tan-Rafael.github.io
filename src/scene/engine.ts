/**
 * Mesin scene: renderer, loop, kamera, interaksi, kualitas adaptif, dan efek lompat dimensi.
 * Semua status ada di sini; dunia (modules.ts) dan efek (fx.ts) hanya menerima nilai per frame.
 */
import * as THREE from 'three';
import { MOBILE_BP } from '../config/layout';
import { createFx, type Fx } from './fx';
import { createWorld, type World } from './modules';
import { DARK, LIGHT, type Palette } from './palette';
import { buildKeys, createRig } from './rig';
import type { SceneApi, SceneData, SceneOptions, SceneSettings, SceneStats, ScreenPoint } from './types';
import { clamp, lerp, smoothstep } from './util';

const FOV_LANDSCAPE = 50;
const FOV_PORTRAIT = 68;
/** Sama dengan breakpoint CSS tata letak ponsel (didefinisikan di config/layout agar bundle awal tidak memuat three.js). */
export { MOBILE_BP };

type Tier = 'high' | 'low';

export function createEngine(opts: SceneOptions): SceneApi {
  const canvas = opts.canvas;
  let settings: SceneSettings = { ...opts.settings };
  let data: SceneData = { ...opts.data };
  let pal: Palette = settings.theme === 'light' ? LIGHT : DARK;
  let disposed = false;
  let lost = false;
  let dirty = true;

  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const dprNative = window.devicePixelRatio || 1;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !coarse && dprNative < 2,
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(pal.bg, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(pal.bg, 0.016);
  const camera = new THREE.PerspectiveCamera(FOV_LANDSCAPE, 1, 0.1, 400);
  scene.add(camera);

  let mobile = false;
  let rig = createRig(buildKeys(false));

  /* ---------- kualitas ---------- */
  let autoTier: Tier = coarse ? 'low' : 'high';
  let dprScale = 1;
  let acc = 0;
  let accN = 0;
  let strikes = 0;
  const wantTier = (): Tier => (settings.quality === 'auto' ? autoTier : settings.quality);

  let tier: Tier = wantTier();
  let world: World;
  let fx: Fx;

  function pixelRatio(): number {
    const cap = settings.quality === 'low' ? 1 : settings.quality === 'high' ? 2 : mobile ? 1.25 : 1.6;
    return Math.max(0.6, Math.min(dprNative, cap) * dprScale);
  }

  function applyScale(): void {
    const px = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    world.pointMaterials.forEach((m) => (m.uniforms.uScale!.value = px));
    fx.setScale(px);
  }

  function applySize(): void {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    const nextMobile = w < MOBILE_BP;
    if (nextMobile !== mobile) {
      mobile = nextMobile;
      rig = createRig(buildKeys(mobile));
    }
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = h > w ? FOV_PORTRAIT : FOV_LANDSCAPE;
    camera.updateProjectionMatrix();
    applyScale();
    dirty = true;
  }

  function build(t: Tier): void {
    if (world) {
      scene.remove(world.root);
      world.dispose();
    }
    if (fx) {
      camera.remove(fx.group);
      fx.dispose();
    }
    tier = t;
    world = createWorld({ pal, tier: t, mobile, data });
    scene.add(world.root);
    fx = createFx({ pal, hi: t === 'high' });
    camera.add(fx.group);
    applyScale();
    dirty = true;
  }

  {
    const w = canvas.clientWidth || window.innerWidth;
    mobile = w < MOBILE_BP;
    rig = createRig(buildKeys(mobile));
    build(tier);
    applySize();
  }

  /* ---------- masukan ---------- */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const drag = { on: false, id: -1, x: 0, y: 0, moved: 0, yaw: 0, pitch: 0 };
  const view = { yaw: 0, pitch: 0 };
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let pickCb: ((id: string) => void) | null = null;
  let frameCb: ((ms: number) => void) | null = null;

  function pickAt(e: PointerEvent): string | null {
    if (Math.abs(sCur - 3) > 0.4) return null;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(world.pickables(), false)[0];
    const id = hit?.object.userData.id as string | undefined;
    return id ?? null;
  }

  const onWindowMove = (e: PointerEvent) => {
    pointer.tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    pointer.ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.on = true;
    drag.id = e.pointerId;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved = 0;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* tidak fatal */
    }
  };
  const onMove = (e: PointerEvent) => {
    if (drag.on && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.yaw = clamp(drag.yaw + dx * 0.005, -0.7, 0.7);
      drag.pitch = clamp(drag.pitch + dy * 0.004, -0.4, 0.4);
      dirty = true;
    } else if (e.pointerType === 'mouse') {
      canvas.style.cursor = pickAt(e) ? 'pointer' : '';
    }
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== drag.id) return;
    drag.on = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* tidak fatal */
    }
    if (drag.moved < 6) {
      const id = pickAt(e);
      if (id) pickCb?.(id);
    }
  };
  const onCancel = (e: PointerEvent) => {
    if (e.pointerId === drag.id) drag.on = false;
  };
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    opts.onContextLost?.();
  };
  const onRestored = () => {
    lost = false;
    dirty = true;
  };
  window.addEventListener('pointermove', onWindowMove, { passive: true });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  canvas.style.touchAction = 'pan-y';

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => applySize()) : null;
  ro?.observe(canvas);
  const onResize = () => applySize();
  window.addEventListener('resize', onResize);

  /* label dan panel kode digambar di kanvas 2D; gambar ulang setelah font siap */
  if (typeof document !== 'undefined' && document.fonts?.load) {
    void Promise.all([document.fonts.load('600 40px "Martian Mono Variable"'), document.fonts.load('400 28px "Martian Mono Variable"')])
      .then(() => {
        if (disposed) return;
        world.setTheme(pal);
        dirty = true;
      })
      .catch(() => undefined);
  }

  /* ---------- frame ---------- */
  let sCur = clamp(opts.getProgress(), 0, 8);
  let time = 0;
  let last = performance.now();
  let frames = 0;
  let lastRenderedS = -1;
  let raf = 0;
  const bg = new THREE.Color();
  const bgB = new THREE.Color();
  const off = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const look = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  function tint(s: number): void {
    const k = clamp(s, 0, 8);
    const i = Math.min(7, Math.floor(k));
    bg.setHex(pal.tints[i] ?? pal.bg).lerp(bgB.setHex(pal.tints[i + 1] ?? pal.bg), k - i);
  }

  function adapt(avg: number): void {
    if (avg <= 26) {
      strikes = 0;
      return;
    }
    if (dprScale > 0.67) {
      dprScale = Math.max(0.66, dprScale - 0.17);
      applySize();
    } else if (autoTier === 'high' && ++strikes >= 2) {
      autoTier = 'low';
      build(wantTier());
    }
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (document.hidden || lost || disposed) {
      last = now;
      return;
    }
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(0.05, Math.max(0, raw));
    const motion = settings.motion;
    const mo = motion ? lerp(0.35, 1, clamp(settings.intensity, 0, 1)) : 0;

    const target = clamp(opts.getProgress(), 0, 8);
    if (motion) sCur += (target - sCur) * (1 - Math.exp(-Math.min(0.25, Math.max(0, raw)) * 5.5));
    else sCur = target;
    if (Math.abs(sCur - target) < 0.0005) sCur = target;

    const swaying = motion && settings.autoRotate;
    const animating = motion || drag.on || Math.abs(view.yaw - drag.yaw) > 0.001 || Math.abs(view.pitch - drag.pitch) > 0.001;
    if (!animating && !dirty && Math.abs(sCur - lastRenderedS) < 0.0001) return;

    if (motion) time += dt * (0.4 + mo * 1.2);
    if (!drag.on) {
      const decay = Math.exp(-dt * 0.45);
      drag.yaw *= decay;
      drag.pitch *= decay;
    }
    const k = 1 - Math.exp(-dt * 6);
    view.yaw += (drag.yaw - view.yaw) * k;
    view.pitch += (drag.pitch - view.pitch) * k;
    const kp = 1 - Math.exp(-dt * 4);
    pointer.x += (pointer.tx - pointer.x) * kp;
    pointer.y += (pointer.ty - pointer.y) * kp;

    /* kamera: jalur Hermite, lalu orbit kecil di sekitar titik pandang */
    const pose = rig.at(sCur);
    look.copy(pose.look);
    off.copy(pose.pos).sub(look);
    const yaw = view.yaw + (swaying ? Math.sin(time * 0.35) * 0.1 * mo : 0);
    const pitch = view.pitch + (swaying ? Math.sin(time * 0.27 + 1) * 0.03 * mo : 0);
    off.applyAxisAngle(UP, yaw);
    axis.set(off.z, 0, -off.x).normalize();
    if (axis.lengthSq() > 0.5) off.applyAxisAngle(axis, -pitch);
    camera.position.copy(look).add(off);
    camera.lookAt(look);
    camera.translateX(pointer.x * 0.35 * mo);
    camera.translateY(-pointer.y * 0.2 * mo);
    camera.updateMatrixWorld(true);

    tint(sCur);
    renderer.setClearColor(bg, 1);
    (scene.fog as THREE.FogExp2).color.copy(bg);

    for (const m of world.pointMaterials) {
      m.uniforms.uTime!.value = time;
      m.uniforms.uTw!.value = mo > 0 ? 1 : 0;
    }
    world.update({ dt, t: time, mo, s: sCur, camera, mobile });

    /* terbang menembus jaringan saraf: puncak di tengah perpindahan dimensi */
    const f = sCur - Math.floor(sCur);
    const bell = sCur <= 0.001 || sCur >= 7.999 ? 0 : smoothstep(0.1, 0.5, f) * (1 - smoothstep(0.5, 0.9, f));
    fx.update({ env: bell, shift: sCur * 24 + time * 1.5 * mo, time, mo, low: tier === 'low' });

    renderer.render(scene, camera);
    frames++;
    lastRenderedS = sCur;
    dirty = false;

    if (motion && raw > 0 && raw < 0.25) {
      const ms = raw * 1000;
      frameCb?.(ms);
      if (settings.quality === 'auto') {
        acc += ms;
        if (++accN >= 90) {
          const avg = acc / accN;
          acc = 0;
          accN = 0;
          adapt(avg);
        }
      }
    }
  }
  raf = requestAnimationFrame(frame);

  /* ---------- API ---------- */
  const tmp = new THREE.Vector3();
  const api: SceneApi = {
    setSettings(s) {
      const prev = settings;
      settings = { ...settings, ...s };
      if (settings.theme !== prev.theme) {
        pal = settings.theme === 'light' ? LIGHT : DARK;
        world.setTheme(pal);
        fx.setTheme(pal);
      }
      if (settings.quality !== prev.quality) {
        dprScale = 1;
        strikes = 0;
        acc = 0;
        accN = 0;
        const t = wantTier();
        if (t !== tier) build(t);
        applySize();
      }
      dirty = true;
    },
    setData(d) {
      data = { ...data, ...d };
      world.setData(d);
      dirty = true;
    },
    resetView() {
      drag.yaw = 0;
      drag.pitch = 0;
      dirty = true;
    },
    getAnchor(k): ScreenPoint | null {
      if (disposed) return null;
      world.anchor(k).getWorldPosition(tmp);
      tmp.project(camera);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      return { x, y, visible: tmp.z > -1 && tmp.z < 1 && x > -40 && x < w + 40 && y > -40 && y < h + 40 };
    },
    onPick(cb) {
      pickCb = cb;
    },
    onFrameTime(cb) {
      frameCb = cb;
    },
    stats(): SceneStats {
      const i = renderer.info;
      return {
        calls: i.render.calls,
        triangles: i.render.triangles,
        points: i.render.points,
        lines: i.render.lines,
        geometries: i.memory.geometries,
        textures: i.memory.textures,
        programs: i.programs?.length ?? 0,
        frames,
        progress: sCur,
        pixelRatio: renderer.getPixelRatio(),
        tier,
      };
    },
    invalidate() {
      dirty = true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      ro?.disconnect();
      world.dispose();
      fx.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  return api;
}
