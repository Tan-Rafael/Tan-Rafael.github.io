import { useEffect, useId, useRef, useState, type MutableRefObject } from 'react';
import type { SceneApi } from '../scene';
import { useSettings, type ThemePref } from '../state/settings';
import { Icon } from './ui';

const THEME_ORDER: ThemePref[] = ['auto', 'dark', 'light'];
const THEME_ICON = { auto: 'monitor', dark: 'moon', light: 'sun' } as const;

export function Controls({ sceneRef, sceneOk, onConsole, onPrint }: { sceneRef: MutableRefObject<SceneApi | null>; sceneOk: boolean; onConsole: () => void; onPrint: () => void }) {
  const { tr, lang, s, set, motion, systemReduced, peek, setPeek } = useSettings();
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState('');
  const pop = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const popId = useId();

  useEffect(() => {
    if (!open) return;
    const st = sceneRef.current?.stats();
    setStats(st ? tr('controls.stats', { tier: st.tier, dpr: st.pixelRatio.toFixed(2) }) : '');
    const onDoc = (e: MouseEvent) => {
      if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Ditandai sudah ditangani supaya Esc yang sama tidak ikut keluar dari mode intip.
        e.preventDefault();
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, sceneRef, tr]);

  const cycleTheme = () => set('theme', THEME_ORDER[(THEME_ORDER.indexOf(s.theme) + 1) % THEME_ORDER.length] as ThemePref);
  const themeName = tr(`controls.theme.${s.theme}`);

  return (
    // Landmark "complementary" berlabel: semua kontrol berada di dalam landmark, dan kita tidak berjanji
    // pada pola toolbar (navigasi panah) yang memang tidak diimplementasikan.
    <aside className="controls" aria-label={tr('controls.label')}>
      <div className="seg" role="group" aria-label={tr('controls.lang')}>
        {(['id', 'en'] as const).map((l) => (
          <button key={l} type="button" className="seg__b" aria-pressed={lang === l} onClick={() => set('lang', l)} lang={l} data-testid={`lang-${l}`}>
            {l.toUpperCase()}
          </button>
        ))}
      </div>
      <button type="button" className="ibtn" onClick={cycleTheme} aria-label={tr('controls.themeCycle', { value: themeName })} title={tr('controls.themeCycle', { value: themeName })} data-testid="theme-cycle">
        <Icon name={THEME_ICON[s.theme]} />
      </button>
      <button
        type="button"
        className="ibtn"
        onClick={() => setPeek(!peek)}
        aria-pressed={peek}
        aria-label={tr('controls.peek')}
        title={sceneOk ? tr('controls.peek') : tr('scene.noWebgl')}
        // Mode intip hanya berarti bila ada adegan 3D yang bisa dilihat.
        disabled={!sceneOk}
        data-testid="peek"
      >
        <Icon name={peek ? 'eyeOff' : 'eye'} />
      </button>
      <button type="button" className="ibtn" onClick={onConsole} aria-label={`${tr('controls.console')} (Ctrl K)`} title={`${tr('controls.console')} (Ctrl K)`} data-testid="open-console">
        <Icon name="terminal" />
      </button>
      <button type="button" className="ibtn hide-sm" onClick={onPrint} aria-label={tr('controls.print')} title={tr('controls.print')}>
        <Icon name="printer" />
      </button>
      <button ref={btn} type="button" className="ibtn" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={popId} aria-label={tr('controls.settings')} title={tr('controls.settings')} data-testid="open-settings">
        <Icon name="sliders" />
      </button>
      {open && (
        <div ref={pop} id={popId} className="pop" role="group" aria-label={tr('controls.settings')}>
          <div className="pop__row">
            <span id={`${popId}-m`}>{tr('controls.motion')}</span>
            <button type="button" role="switch" aria-checked={motion} aria-labelledby={`${popId}-m`} className="switch" onClick={() => set('motion', motion ? 'off' : 'on')} data-testid="motion-switch">
              <i />
              <span className="sr-only">{motion ? tr('controls.motionOn') : tr('controls.motionOff')}</span>
            </button>
          </div>
          {systemReduced && s.motion === 'auto' && <p className="pop__note">{tr('controls.motionSystem')}</p>}
          <label className="pop__row pop__row--col">
            <span>{tr('controls.intensity')}</span>
            <input type="range" min={0} max={100} value={Math.round(s.intensity * 100)} disabled={!motion} onChange={(e) => set('intensity', Number(e.target.value) / 100)} data-testid="intensity" />
          </label>
          <div className="pop__row">
            <span id={`${popId}-s`}>{tr('controls.sway')}</span>
            <button type="button" role="switch" aria-checked={s.sway} aria-labelledby={`${popId}-s`} className="switch" disabled={!motion} onClick={() => set('sway', !s.sway)}>
              <i />
            </button>
          </div>
          <label className="pop__row">
            <span>{tr('controls.quality')}</span>
            <select value={s.quality} onChange={(e) => set('quality', e.target.value as typeof s.quality)} data-testid="quality">
              <option value="auto">{tr('controls.quality.auto')}</option>
              <option value="high">{tr('controls.quality.high')}</option>
              <option value="low">{tr('controls.quality.low')}</option>
            </select>
          </label>
          <button type="button" className="btn btn--sm" onClick={() => sceneRef.current?.resetView()} disabled={!sceneOk}>
            <Icon name="reset" size={14} />
            {tr('controls.resetView')}
          </button>
          {stats && <p className="pop__note">{stats}</p>}
        </div>
      )}
    </aside>
  );
}
