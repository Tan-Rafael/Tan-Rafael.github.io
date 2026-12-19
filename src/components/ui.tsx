import type { ReactNode } from 'react';
import { panelSide } from '../data/sections';
import { useSettings } from '../state/settings';

const PATHS = {
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  monitor: 'M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 20h8M12 16v4',
  sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 3l18 18',
  terminal: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9l3 3-3 3M12 15h5',
  printer: 'M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M8 14h8v7H8z',
  reset: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5',
  close: 'M6 6l12 12M18 6L6 18',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  fork: 'M7 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 7v2a3 3 0 0 0 3 3h4a3 3 0 0 0 3-3V7M12 12v5',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  check: 'M5 12l5 5 9-10',
  play: 'M8 5v14l11-7z',
  pause: 'M8 5v14M16 5v14',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Judul yang "ditulis ulang" oleh pengendali efek. Label aksesibilitas selalu teks akhir. */
export function ScrambleHeading({ k, id, text, level = 2 }: { k: number; id: string; text: string; level?: 1 | 2 }) {
  const Tag = level === 1 ? 'h1' : 'h2';
  return (
    <Tag id={id} className="h" data-scramble="" data-k={k} data-text={text} aria-label={text}>
      <span className="scr__ghost" aria-hidden="true">
        {text}
      </span>
      <span className="scr__live" aria-hidden="true" />
    </Tag>
  );
}

/** Paragraf yang kata-katanya diungkap satu per satu mengikuti scroll (kelas .rw diatur pengendali efek). */
export function Reveal({ k, text, className }: { k: number; text: string; className?: string }) {
  const side = panelSide(k);
  const parts = text.split(/(\s+)/);
  return (
    <p className={className ? `lead ${className}` : 'lead'} data-reveal="" data-k={k} data-side={side}>
      {parts.map((w, i) =>
        /^\s+$/.test(w) || w === '' ? (
          w
        ) : (
          <span key={i} className="rw">
            {w}
          </span>
        ),
      )}
    </p>
  );
}

export function SampleBadge() {
  const { tr } = useSettings();
  return <span className="badge">{tr('sample.badge')}</span>;
}

export function Chip({ children, active, onClick, count }: { children: ReactNode; active?: boolean; onClick?: () => void; count?: number }) {
  return (
    <button type="button" className={`chip${active ? ' is-on' : ''}`} aria-pressed={active} onClick={onClick}>
      {children}
      {count !== undefined && <span className="chip__n">{count}</span>}
    </button>
  );
}
