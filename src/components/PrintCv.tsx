import { siteConfig } from '../config/site';
import { contactChannels, profile } from '../data/profile';
import { skills } from '../data/skills';
import { timeline } from '../data/timeline';
import type { Project } from '../data/types';
import { formatDate, pick } from '../i18n';
import { useSettings } from '../state/settings';

/** CV satu halaman dari data profil. Tersembunyi di layar; tampil saat dicetak. Entri contoh tidak ikut dicetak. */
export function PrintCv({ projects }: { projects: readonly Project[] }) {
  const { tr, lang } = useSettings();
  const real = projects.filter((p) => !p.sample).slice(0, 5);
  const sk = skills.filter((s) => !s.sample);
  const tl = timeline.filter((i) => !i.sample);
  return (
    <article className="cv" aria-hidden="true" data-testid="cv">
      <header className="cv__head">
        <h1>{profile.name}</h1>
        <p className="cv__role">{tr('hero.role')}</p>
        <p className="cv__links">
          {profile.githubUrl.replace(/^https?:\/\//, '')} | @{siteConfig.handle}
        </p>
      </header>
      <section>
        <h2>{tr('cv.about')}</h2>
        <p>{pick(lang, profile.about)}</p>
      </section>
      <section>
        <h2>{tr('cv.skills')}</h2>
        <p>{sk.map((s) => s.name).join(', ')}</p>
      </section>
      {real.length > 0 && (
        <section>
          <h2>{tr('cv.projects')}</h2>
          <ul>
            {real.map((p) => (
              <li key={p.id}>
                <b>{p.title}</b>
                {p.language ? ` (${p.language})` : ''}
                {p.description ? `: ${pick(lang, p.description as never)}` : ''}
                {p.url ? ` ${p.url.replace(/^https?:\/\//, '')}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
      {tl.length > 0 && (
        <section>
          <h2>{tr('cv.journey')}</h2>
          <ul>
            {tl.map((i, n) => (
              <li key={n}>
                <b>{i.when}</b> {pick(lang, i.title)}
                {i.detail ? `: ${pick(lang, i.detail)}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>{tr('cv.contact')}</h2>
        <ul>
          {contactChannels.map((c) => (
            <li key={c.id}>
              {c.label}: {c.value}
            </li>
          ))}
        </ul>
      </section>
      <footer className="cv__foot">{tr('cv.generated', { date: formatDate(lang, Date.now()) })}</footer>
    </article>
  );
}
