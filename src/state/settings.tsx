import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Lang } from '../data/types';
import { t as translate, type Key, type Vars } from '../i18n';
import { readJson, writeJson } from '../lib/storage';
import type { Quality } from '../scene';

export type ThemePref = 'auto' | 'dark' | 'light';
export type MotionPref = 'auto' | 'on' | 'off';

export interface UserSettings {
  lang: Lang;
  theme: ThemePref;
  motion: MotionPref;
  intensity: number;
  sway: boolean;
  quality: Quality;
}

export const defaultSettings = (lang: Lang): UserSettings => ({ lang, theme: 'auto', motion: 'auto', intensity: 0.7, sway: true, quality: 'auto' });

const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (typeof v === 'string' && (all as readonly string[]).includes(v) ? (v as T) : d);

export function sanitizeSettings(raw: unknown, fallbackLang: Lang): UserSettings {
  const d = defaultSettings(fallbackLang);
  if (typeof raw !== 'object' || raw === null) return d;
  const r = raw as Record<string, unknown>;
  const inten = typeof r.intensity === 'number' && Number.isFinite(r.intensity) ? Math.min(1, Math.max(0, r.intensity)) : d.intensity;
  return {
    lang: oneOf(r.lang, ['id', 'en'] as const, d.lang),
    theme: oneOf(r.theme, ['auto', 'dark', 'light'] as const, d.theme),
    motion: oneOf(r.motion, ['auto', 'on', 'off'] as const, d.motion),
    intensity: inten,
    sway: typeof r.sway === 'boolean' ? r.sway : d.sway,
    quality: oneOf(r.quality, ['auto', 'high', 'low'] as const, d.quality),
  };
}

export function detectLang(navLang: string | undefined, query: string): Lang {
  const q = new URLSearchParams(query).get('lang');
  if (q === 'id' || q === 'en') return q;
  return (navLang ?? '').toLowerCase().startsWith('id') ? 'id' : 'en';
}

export interface SettingsApi {
  s: UserSettings;
  set<K extends keyof UserSettings>(key: K, value: UserSettings[K]): void;
  /** Tema efektif setelah memperhitungkan preferensi sistem. */
  theme: 'dark' | 'light';
  /** Gerak efektif (preferensi pengguna atau prefers-reduced-motion). */
  motion: boolean;
  systemReduced: boolean;
  peek: boolean;
  setPeek(v: boolean): void;
  lang: Lang;
  tr(key: Key, vars?: Vars): string;
}

const Ctx = createContext<SettingsApi | null>(null);

function useMedia(query: string, initial: boolean): boolean {
  const [v, setV] = useState(() => (typeof matchMedia === 'function' ? matchMedia(query).matches : initial));
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia(query);
    const on = () => setV(m.matches);
    on();
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, [query]);
  return v;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<UserSettings>(() => sanitizeSettings(readJson('settings'), detectLang(navigator.language, location.search)));
  const [peek, setPeek] = useState(false);
  const systemLight = useMedia('(prefers-color-scheme: light)', false);
  const systemReduced = useMedia('(prefers-reduced-motion: reduce)', false);

  const set = useCallback<SettingsApi['set']>((key, value) => {
    setS((prev) => {
      const next = { ...prev, [key]: value };
      writeJson('settings', next);
      return next;
    });
  }, []);

  const theme: 'dark' | 'light' = s.theme === 'auto' ? (systemLight ? 'light' : 'dark') : s.theme;
  const motion = s.motion === 'auto' ? !systemReduced : s.motion === 'on';

  useEffect(() => {
    const el = document.documentElement;
    el.dataset.theme = theme;
    el.dataset.motion = motion ? 'on' : 'off';
    el.lang = s.lang;
    el.style.colorScheme = theme;
  }, [theme, motion, s.lang]);

  const api = useMemo<SettingsApi>(
    () => ({ s, set, theme, motion, systemReduced, peek, setPeek, lang: s.lang, tr: (key, vars) => translate(s.lang, key, vars) }),
    [s, set, theme, motion, systemReduced, peek],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useSettings(): SettingsApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSettings harus dipakai di dalam SettingsProvider');
  return v;
}
