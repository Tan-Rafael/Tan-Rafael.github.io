import { useMemo, useState } from 'react';
import type { Project } from '../../data/types';
import { formatNumber, pick } from '../../i18n';
import { emptyFilter, facets, filterProjects, type ProjectFilter, type SortKey } from '../../lib/projects';
import { useApp } from '../../state/app';
import { useSettings } from '../../state/settings';
import { Section } from '../Section';
import { Chip, Icon, Reveal, SampleBadge, ScrambleHeading } from '../ui';

export const langColor = (name: string | null): string => {
  if (!name) return 'var(--muted)';
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 70% 60%)`;
};

function Card({ p, onOpen }: { p: Project; onOpen: () => void }) {
  const { tr, lang } = useSettings();
  const desc = pick(lang, p.description as never) || tr('projects.noDescription');
  return (
    <li>
      <button type="button" className="card" onClick={onOpen} aria-haspopup="dialog">
        <span className="card__top">
          <span className="card__title">{p.title}</span>
          {p.pinned && <span className="badge badge--pin">{tr('projects.pin')}</span>}
          {p.sample && <SampleBadge />}
        </span>
        <span className="card__desc">{desc}</span>
        <span className="card__meta">
          {p.language && (
            <span className="card__lang">
              <i style={{ background: langColor(p.language) }} aria-hidden="true" />
              {p.language}
            </span>
          )}
          <span className="card__stars">
            <Icon name="star" size={14} />
            {formatNumber(lang, p.stars)}
          </span>
          <span className="card__open">{tr('projects.open')}</span>
        </span>
      </button>
    </li>
  );
}

export function Projects() {
  const { tr, lang } = useSettings();
  const { projects, openProject, gh } = useApp();
  const [f, setF] = useState<ProjectFilter>(emptyFilter);
  const fac = useMemo(() => facets(projects), [projects]);
  const list = useMemo(() => filterProjects(projects, f, lang), [projects, f, lang]);
  const filtered = f.query !== '' || f.language !== null || f.topic !== null;
  const onlySamples = projects.length > 0 && projects.every((p) => p.origin === 'sample');
  // Catatan di bawah kartu contoh harus jujur soal penyebabnya: masih memuat, gagal memuat, atau memang belum ada repo.
  const status = gh.state.status;
  const sampleNote = status === 'idle' || status === 'loading' ? 'projects.loadingRepos' : status === 'error' || status === 'ratelimited' ? 'projects.repoError' : 'projects.noRepos';
  return (
    <Section k={3} id="projects" wide>
      <ScrambleHeading k={3} id="projects-title" text={tr('projects.title')} />
      <Reveal key={lang} k={3} text={tr('projects.lead')} />
      <div className="filters" role="search" aria-label={tr('projects.filters')}>
        <div className="filters__row">
          <label className="field field--grow">
            <span className="sr-only">{tr('projects.search')}</span>
            <Icon name="search" size={16} />
            <input
              id="project-search"
              type="search"
              value={f.query}
              placeholder={tr('projects.searchPlaceholder')}
              autoComplete="off"
              onChange={(e) => setF({ ...f, query: e.target.value })}
            />
          </label>
          <label className="field">
            <span className="field__label">{tr('projects.sort')}</span>
            <select id="project-sort" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value as SortKey })}>
              <option value="pinned">{tr('projects.sort.pinned')}</option>
              <option value="stars">{tr('projects.sort.stars')}</option>
              <option value="recent">{tr('projects.sort.recent')}</option>
            </select>
          </label>
        </div>
        {fac.languages.length > 0 && (
          <div className="chips" role="group" aria-label={tr('projects.language')}>
            <Chip active={f.language === null} onClick={() => setF({ ...f, language: null })}>
              {tr('projects.all')}
            </Chip>
            {fac.languages.map((l) => (
              <Chip key={l.name} active={f.language === l.name} count={l.count} onClick={() => setF({ ...f, language: f.language === l.name ? null : l.name })}>
                {l.name}
              </Chip>
            ))}
          </div>
        )}
        {fac.topics.length > 0 && (
          <div className="chips" role="group" aria-label={tr('projects.topic')}>
            <Chip active={f.topic === null} onClick={() => setF({ ...f, topic: null })}>
              {tr('projects.all')}
            </Chip>
            {fac.topics.map((t) => (
              <Chip key={t.name} active={f.topic === t.name} count={t.count} onClick={() => setF({ ...f, topic: f.topic === t.name ? null : t.name })}>
                {t.name}
              </Chip>
            ))}
          </div>
        )}
      </div>
      <p className="count" role="status" aria-live="polite">
        {tr('projects.count', { n: list.length, total: projects.length })}
      </p>
      {list.length > 0 ? (
        <ul className="cards">
          {list.map((p) => (
            <Card key={p.id} p={p} onOpen={() => openProject(p)} />
          ))}
        </ul>
      ) : (
        <div className="empty">
          <p>{tr('projects.empty')}</p>
          {filtered && (
            <button type="button" className="btn" onClick={() => setF({ ...emptyFilter, sort: f.sort })}>
              {tr('projects.clear')}
            </button>
          )}
        </div>
      )}
      {onlySamples && <p className="note">{tr(sampleNote)}</p>}
    </Section>
  );
}
