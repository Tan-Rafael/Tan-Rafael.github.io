import { useEffect, useRef } from 'react';
import type { Project } from '../data/types';
import { formatDate, formatNumber, pick } from '../i18n';
import { useBackdropClose } from '../lib/useBackdropClose';
import { useSettings } from '../state/settings';
import { Icon, SampleBadge } from './ui';

export function ProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { tr, lang } = useSettings();
  const dlg = useRef<HTMLDialogElement>(null);
  useBackdropClose(dlg, onClose);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (project && !d.open) d.showModal();
    else if (!project && d.open) d.close();
  }, [project]);
  const p = project;
  const desc = p ? pick(lang, p.description as never) || tr('projects.noDescription') : '';
  return (
    <dialog
      ref={dlg}
      className="dlg dlg--project"
      aria-labelledby="pd-title"
      // Event "close" dikirim sebagai task terpisah. Bila dialog sudah dibuka lagi sebelum event lama tiba, abaikan.
      onClose={() => {
        if (!dlg.current?.open) onClose();
      }}
      data-testid="project-dialog"
    >
      {p && (
        <div className="pd">
          <div className="pd__head">
            <h2 id="pd-title">{p.title}</h2>
            {p.pinned && <span className="badge badge--pin">{tr('projects.pin')}</span>}
            {p.sample && <SampleBadge />}
            <button type="button" className="ibtn pd__close" onClick={onClose} aria-label={tr('dialog.close')}>
              <Icon name="close" />
            </button>
          </div>
          <p className="pd__desc">{desc}</p>
          <dl className="facts facts--tight">
            {p.language && (
              <div>
                <dt>{tr('dialog.language')}</dt>
                <dd>{p.language}</dd>
              </div>
            )}
            <div>
              <dt>{tr('github.stars')}</dt>
              <dd>{formatNumber(lang, p.stars)}</dd>
            </div>
            <div>
              <dt>{tr('dialog.forks')}</dt>
              <dd>{formatNumber(lang, p.forks)}</dd>
            </div>
            {p.pushedAt && (
              <div>
                <dt>{tr('dialog.updated')}</dt>
                <dd>{formatDate(lang, p.pushedAt)}</dd>
              </div>
            )}
          </dl>
          {p.topics.length > 0 && (
            <div className="pd__topics">
              <span className="sr-only">{tr('dialog.topics')}</span>
              {p.topics.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
            </div>
          )}
          <div className="actions">
            {p.url ? (
              <a className="btn btn--primary" href={p.url} target="_blank" rel="noopener noreferrer">
                {tr('dialog.viewRepo')}
                <Icon name="external" size={16} />
              </a>
            ) : (
              <p className="note">{tr('dialog.noLink')}</p>
            )}
            <button type="button" className="btn" onClick={onClose}>
              {tr('dialog.close')}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
