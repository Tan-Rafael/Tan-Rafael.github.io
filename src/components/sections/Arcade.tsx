import { useRef } from 'react';
import { useApp, type ArcadeTab } from '../../state/app';
import { useSettings } from '../../state/settings';
import { Section } from '../Section';
import { PythonLab } from '../PythonLab';
import { Snake } from '../Snake';
import { Reveal, ScrambleHeading } from '../ui';

const TABS: readonly ArcadeTab[] = ['snake', 'python'];

export function Arcade() {
  const { tr, lang } = useSettings();
  const { arcadeTab, setArcadeTab } = useApp();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    const next = TABS[n] as ArcadeTab;
    setArcadeTab(next);
    refs.current[next]?.focus();
  };
  return (
    <Section k={6} id="arcade" wide>
      <ScrambleHeading k={6} id="arcade-title" text={tr('arcade.title')} />
      <Reveal key={lang} k={6} text={tr('arcade.lead')} />
      <div className="tabs" role="tablist" aria-label={tr('arcade.title')}>
        {TABS.map((t, i) => (
          <button
            key={t}
            ref={(el) => {
              refs.current[t] = el;
            }}
            id={`tab-${t}`}
            role="tab"
            type="button"
            className="tab"
            aria-selected={arcadeTab === t}
            aria-controls={`panel-${t}`}
            tabIndex={arcadeTab === t ? 0 : -1}
            onClick={() => setArcadeTab(t)}
            onKeyDown={(e) => onKey(e, i)}
            data-testid={`tab-${t}`}
          >
            {tr(t === 'snake' ? 'arcade.tab.snake' : 'arcade.tab.python')}
          </button>
        ))}
      </div>
      <div id="panel-snake" role="tabpanel" aria-labelledby="tab-snake" hidden={arcadeTab !== 'snake'}>
        {arcadeTab === 'snake' && <Snake />}
      </div>
      <div id="panel-python" role="tabpanel" aria-labelledby="tab-python" hidden={arcadeTab !== 'python'}>
        {arcadeTab === 'python' && <PythonLab />}
      </div>
    </Section>
  );
}
