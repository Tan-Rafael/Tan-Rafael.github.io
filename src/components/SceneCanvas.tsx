import { useEffect, useRef, type MutableRefObject } from 'react';
import type { SceneApi, SceneData, SceneSettings } from '../scene';
import { hasWebGL } from '../lib/webgl';
import { useSettings } from '../state/settings';

export type SceneStatus = 'loading' | 'ready' | 'nowebgl' | 'lost';

interface Props {
  getProgress: () => number;
  sceneRef: MutableRefObject<SceneApi | null>;
  data: SceneData;
  onPick: (id: string) => void;
  onStatus: (s: SceneStatus) => void;
}

/** Kanvas 3D dibuat secara imperatif per mount: aman untuk StrictMode dan melepas konteks GPU saat dibuang. */
export function SceneCanvas({ getProgress, sceneRef, data, onPick, onStatus }: Props) {
  const { s, theme, motion, lang } = useSettings();
  const host = useRef<HTMLDivElement>(null);
  const settings: SceneSettings = { motion, intensity: s.intensity, autoRotate: s.sway, quality: s.quality, theme, lang };
  const latest = useRef({ settings, data, onPick, onStatus, getProgress });
  latest.current = { settings, data, onPick, onStatus, getProgress };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // Tanpa WebGL: jangan unduh berkas adegan 3D sama sekali; konten tetap tampil penuh.
    if (!hasWebGL()) {
      latest.current.onStatus('nowebgl');
      return;
    }
    let disposed = false;
    let api: SceneApi | null = null;
    const canvas = document.createElement('canvas');
    canvas.className = 'scene__canvas';
    el.appendChild(canvas);
    latest.current.onStatus('loading');
    void import('../scene')
      .then((mod) => {
        if (disposed) return;
        const l = latest.current;
        api = mod.createScene({ canvas, getProgress: () => latest.current.getProgress(), settings: l.settings, data: l.data, onContextLost: () => latest.current.onStatus('lost') });
        api.onPick((id) => latest.current.onPick(id));
        sceneRef.current = api;
        latest.current.onStatus('ready');
      })
      .catch(() => {
        if (!disposed) latest.current.onStatus('nowebgl');
      });
    return () => {
      disposed = true;
      api?.dispose();
      sceneRef.current = null;
      canvas.remove();
    };
  }, [sceneRef]);

  useEffect(() => {
    sceneRef.current?.setSettings(settings);
  }, [settings.motion, settings.intensity, settings.autoRotate, settings.quality, settings.theme, settings.lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    sceneRef.current?.setData(data);
  }, [data, sceneRef]);

  return <div ref={host} className="scene" aria-hidden="true" />;
}
