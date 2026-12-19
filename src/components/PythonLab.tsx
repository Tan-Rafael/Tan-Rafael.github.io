import { useCallback, useEffect, useRef, useState } from 'react';
import { resolvePyodideBase } from '../config/pyodide';
import { BASE } from '../config/runtime';
import { siteConfig } from '../config/site';
import { useSettings } from '../state/settings';
import { Icon } from './ui';

export const SAMPLE_CODE = `import math
import random


class Neuron:
    def __init__(self, n_inputs):
        self.w = [random.uniform(-1, 1) for _ in range(n_inputs)]
        self.b = 0.0

    def __call__(self, x):
        z = sum(wi * xi for wi, xi in zip(self.w, x)) + self.b
        return 1 / (1 + math.exp(-z))


random.seed(7)
neuron = Neuron(3)
print("output:", round(neuron([0.5, -1.2, 0.8]), 4))
`;

export const pyodideBase = (): string =>
  resolvePyodideBase((import.meta.env.VITE_PYODIDE_BASE as string | undefined) || siteConfig.pyodideBaseUrl, BASE, siteConfig.pyodideVersion);

type Phase = 'idle' | 'loading' | 'ready' | 'running' | 'done' | 'error';
const RUN_TIMEOUT_MS = 20000;
const MAX_VISIBLE = 20000;

export function PythonLab() {
  const { tr } = useSettings();
  const [code, setCode] = useState(SAMPLE_CODE);
  const [out, setOut] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [info, setInfo] = useState('');
  const worker = useRef<Worker | null>(null);
  const pending = useRef<string | null>(null);
  const timer = useRef(0);
  const ready = useRef(false);

  const kill = useCallback(() => {
    window.clearTimeout(timer.current);
    worker.current?.terminate();
    worker.current = null;
    ready.current = false;
    pending.current = null;
  }, []);

  useEffect(() => kill, [kill]);

  const post = useCallback(
    (src: string) => {
      setOut('');
      setPhase('running');
      worker.current?.postMessage({ type: 'run', code: src });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        kill();
        setPhase('error');
        setInfo(tr('py.timeout', { s: RUN_TIMEOUT_MS / 1000 }));
      }, RUN_TIMEOUT_MS);
    },
    [kill, tr],
  );

  const onMessage = useCallback(
    (e: MessageEvent) => {
      const m = e.data as { type: string; text?: string; ms?: number; message?: string; failed?: boolean };
      if (m.type === 'ready') {
        ready.current = true;
        setPhase('ready');
        const src = pending.current;
        pending.current = null;
        if (src !== null) post(src);
      } else if (m.type === 'out') {
        setOut((o) => (o.length > MAX_VISIBLE ? o : `${o}${m.text ?? ''}\n`));
      } else if (m.type === 'trunc') {
        setOut((o) => `${o}${tr('py.truncated')}\n`);
      } else if (m.type === 'done') {
        window.clearTimeout(timer.current);
        setPhase(m.failed ? 'error' : 'done');
        setInfo(tr(m.failed ? 'py.failed' : 'py.done', { ms: m.ms ?? 0 }));
      } else if (m.type === 'error') {
        kill();
        setPhase('error');
        setInfo(tr('py.error', { msg: m.message ?? '' }));
      }
    },
    [kill, post, tr],
  );

  const run = useCallback(() => {
    if (phase === 'running' || phase === 'loading') return;
    if (worker.current && ready.current) {
      post(code);
      return;
    }
    try {
      const w = new Worker(`${BASE}py-worker.js`);
      worker.current = w;
      w.onmessage = onMessage;
      w.onerror = (ev) => {
        kill();
        setPhase('error');
        setInfo(tr('py.error', { msg: ev.message || 'worker' }));
      };
      pending.current = code;
      setOut('');
      setPhase('loading');
      w.postMessage({ type: 'init', base: pyodideBase() });
    } catch (err) {
      setPhase('error');
      setInfo(tr('py.error', { msg: err instanceof Error ? err.message : String(err) }));
    }
  }, [code, kill, onMessage, phase, post, tr]);

  const stop = () => {
    kill();
    setPhase('idle');
    setInfo(tr('py.stopped'));
    setOut((o) => o);
  };

  const busy = phase === 'running' || phase === 'loading';
  const statusText =
    phase === 'loading' ? tr('py.loading') : phase === 'running' ? tr('py.running') : phase === 'ready' ? tr('py.ready') : phase === 'idle' && info ? info : phase === 'idle' ? tr('py.hint') : info;

  return (
    <div className="pylab">
      <label className="pylab__label" htmlFor="py-code">
        {tr('py.code')}
      </label>
      <textarea
        id="py-code"
        className="pylab__code"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        rows={12}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            run();
          }
        }}
      />
      <div className="pylab__bar">
        <button type="button" className="btn btn--primary btn--sm" onClick={run} disabled={busy} data-testid="py-run">
          <Icon name="play" size={14} />
          {tr('py.run')}
        </button>
        <button type="button" className="btn btn--sm" onClick={stop} disabled={!busy} data-testid="py-stop">
          {tr('py.stop')}
        </button>
        <button type="button" className="btn btn--sm" onClick={() => setCode(SAMPLE_CODE)} disabled={code === SAMPLE_CODE}>
          <Icon name="reset" size={14} />
          {tr('py.reset')}
        </button>
        <span className={`pylab__status pylab__status--${phase}`} role="status" aria-live="polite" data-testid="py-status">
          {statusText}
        </span>
      </div>
      {phase === 'loading' && <p className="note">{tr('py.loadingNote')}</p>}
      <p className="pylab__label">{tr('py.output')}</p>
      <pre className="pylab__out" aria-live="polite" data-testid="py-out">
        {out}
      </pre>
    </div>
  );
}
