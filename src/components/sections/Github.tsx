import { useMemo } from 'react';
import { profile } from '../../data/profile';
import { formatAgo, formatNumber, type Key } from '../../i18n';
import { useApp } from '../../state/app';
import { useSettings } from '../../state/settings';
import { Section } from '../Section';
import { Icon, Reveal, ScrambleHeading } from '../ui';
import { langColor } from './Projects';

const level = (v: number, max: number): number => (v <= 0 || max <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((v / max) * 4))));

export function Github() {
  const { tr, lang } = useSettings();
  const { gh } = useApp();
  const { state, reload, loadedAt } = gh;
  const data = state.data;
  const ago = formatAgo(lang, Math.max(0, Date.now() - (data ? Date.parse(data.generatedAt) || loadedAt : loadedAt)));

  const statusKey: Key =
    state.status === 'loading' || state.status === 'idle'
      ? 'github.state.loading'
      : state.status === 'empty'
        ? 'github.state.empty'
        : state.status === 'error'
          ? 'github.state.error'
          : state.status === 'ratelimited'
            ? 'github.state.ratelimited'
            : state.stale
              ? 'github.state.stale'
              : state.source === 'snapshot'
                ? 'github.state.snapshot'
                : state.source === 'cache'
                  ? 'github.state.cache'
                  : 'github.state.ready';
  const canRetry = state.status === 'error' || state.status === 'ratelimited' || state.stale;
  const tone = state.status === 'ready' && !state.stale ? 'ok' : state.status === 'loading' || state.status === 'idle' ? 'busy' : 'warn';

  const act = data?.activity ?? null;
  const flat = useMemo(() => (act ? act.weeks.flat() : []), [act]);
  const max = useMemo(() => Math.max(0, ...flat), [flat]);

  return (
    <Section k={4} id="github" wide>
      <ScrambleHeading k={4} id="github-title" text={tr('github.title')} />
      <Reveal key={lang} k={4} text={tr('github.lead')} />
      <p className={`status status--${tone}`} role="status" aria-live="polite">
        <i aria-hidden="true" />
        {tr(statusKey, { when: ago })}
        {canRetry && (
          <button type="button" className="link" onClick={reload}>
            {tr('github.retry')}
          </button>
        )}
      </p>
      {data && (
        <>
          <dl className="stats">
            <div>
              <dt>{tr('github.repos')}</dt>
              <dd>{formatNumber(lang, data.totals.repos)}</dd>
            </div>
            <div>
              <dt>{tr('github.stars')}</dt>
              <dd>{formatNumber(lang, data.totals.stars)}</dd>
            </div>
            <div>
              <dt>{tr('github.followers')}</dt>
              <dd>{formatNumber(lang, data.user.followers)}</dd>
            </div>
          </dl>
          {data.languages.length > 0 && (
            <div className="langs">
              <h3>{tr('github.languages')}</h3>
              <ul>
                {data.languages.slice(0, 5).map((l) => (
                  <li key={l.name}>
                    <span className="langs__name">{l.name}</span>
                    <span className="langs__bar" aria-hidden="true">
                      <i style={{ width: `${Math.max(3, Math.round(l.share * 100))}%`, background: langColor(l.name) }} />
                    </span>
                    <span className="langs__pct">{Math.round(l.share * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="activity">
            <h3>{tr('github.activity')}</h3>
            {act && flat.length > 0 ? (
              <>
                <div className="heat" role="img" aria-label={tr('github.activityNote', { n: act.total })}>
                  {flat.map((v, i) => (
                    <i key={i} data-l={level(v, max)} />
                  ))}
                </div>
                <p className="note">
                  {tr('github.activityNote', { n: formatNumber(lang, act.total) })}
                  {act.source === 'events' ? ` ${tr('github.activityEstimated')}` : ''}
                </p>
              </>
            ) : (
              <p className="note">{tr('github.noActivity')}</p>
            )}
          </div>
        </>
      )}
      <div className="actions">
        <a className="btn" href={profile.githubUrl} target="_blank" rel="noopener noreferrer">
          {tr('github.profile')}
          <Icon name="external" size={16} />
        </a>
      </div>
    </Section>
  );
}
