import type { ReactNode } from 'react';
import { panelSide } from '../data/sections';
import type { SectionId } from '../data/types';

export function Section({ k, id, wide, hero, children }: { k: number; id: SectionId; wide?: boolean; hero?: boolean; children: ReactNode }) {
  const side = panelSide(k);
  return (
    <section id={id} data-k={k} data-side={side} className={`sec sec--${side}`} aria-labelledby={`${id}-title`} tabIndex={-1}>
      <div className={`panel${wide ? ' panel--wide' : ''}${hero ? ' panel--hero' : ''}`}>
        <div className="panel__bar" aria-hidden="true">
          <span className="panel__led" />
          <span className="panel__path">~/{id}</span>
          <span className="panel__dim">{String(k + 1).padStart(2, '0')}/09</span>
        </div>
        <div className="panel__body">{children}</div>
      </div>
    </section>
  );
}
