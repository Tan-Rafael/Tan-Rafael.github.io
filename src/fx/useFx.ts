import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import type { SceneApi } from '../scene';
import type { Tracker } from '../lib/progress';
import { useSettings } from '../state/settings';
import { createFxController, type FxController } from './controller';

interface Args {
  holo: RefObject<HTMLCanvasElement | null>;
  laser: RefObject<HTMLCanvasElement | null>;
  tracker: MutableRefObject<Tracker | null>;
  sceneRef: MutableRefObject<SceneApi | null>;
  captions: readonly string[];
  onSection: (k: number) => void;
}

/** Menjalankan pengendali efek halaman dan menyalin pengaturan terbaru ke dalamnya. */
export function useFx({ holo, laser, tracker, sceneRef, captions, onSection }: Args): MutableRefObject<FxController | null> {
  const { s, theme, motion, peek, lang } = useSettings();
  const ctl = useRef<FxController | null>(null);
  const live = useRef({ motion, mo: 0.35 + 0.65 * s.intensity, theme, lang, captions, peek });
  live.current = { motion, mo: 0.35 + 0.65 * s.intensity, theme, lang, captions, peek };
  const cb = useRef(onSection);
  cb.current = onSection;

  useEffect(() => {
    const h = holo.current;
    const l = laser.current;
    if (!h || !l) return;
    const c = createFxController({
      holo: h,
      laser: l,
      getProgress: () => tracker.current?.get() ?? 0,
      getScene: () => sceneRef.current,
      getSettings: () => live.current,
      onSection: (k) => cb.current(k),
    });
    ctl.current = c;
    return () => {
      c.dispose();
      ctl.current = null;
    };
  }, [holo, laser, tracker, sceneRef]);

  const first = useRef(true);
  useEffect(() => {
    // setelah bahasa berganti, teks dirender ulang: pindai ulang lalu tulis ulang judul dan kata
    if (first.current) {
      first.current = false;
      return;
    }
    ctl.current?.rescan();
    ctl.current?.bump();
  }, [lang]);

  return ctl;
}
