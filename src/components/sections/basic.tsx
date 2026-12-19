import { useEffect, useRef, useState } from 'react';
import { siteConfig } from '../../config/site';
import { contactChannels, profile } from '../../data/profile';
import { roadmap } from '../../data/roadmap';
import { skills } from '../../data/skills';
import { timeline } from '../../data/timeline';
import type { SkillGroup } from '../../data/types';
import { pick, type Key } from '../../i18n';
import { useApp } from '../../state/app';
import { useSettings } from '../../state/settings';
import { Section } from '../Section';
import { Icon, Reveal, SampleBadge, ScrambleHeading } from '../ui';

export function Hero() {
  const { tr, lang } = useSettings();
  const { openConsole, goTo } = useApp();
  return (
    <Section k={0} id="hero" hero>
      <p className="kicker">{tr('hero.role')}</p>
      <ScrambleHeading k={0} id="hero-title" level={1} text={profile.name} />
      <Reveal key={lang} k={0} text={pick(lang, profile.heroLine)} />
      <div className="actions">
        <button type="button" className="btn btn--primary" onClick={() => goTo('projects')}>
          {tr('hero.cta.projects')}
        </button>
        <button type="button" className="btn" onClick={openConsole}>
          <Icon name="terminal" />
          {tr('hero.cta.console')}
          <kbd>Ctrl K</kbd>
        </button>
      </div>
      <p className="hint">{tr('hero.scroll')}</p>
    </Section>
  );
}

export function About() {
  const { tr, lang } = useSettings();
  return (
    <Section k={1} id="about">
      <ScrambleHeading k={1} id="about-title" text={tr('about.title')} />
      <Reveal key={lang} k={1} text={pick(lang, profile.about)} />
      <dl className="facts">
        <div>
          <dt>{tr('about.fact.name')}</dt>
          <dd>{profile.name}</dd>
        </div>
        <div>
          <dt>{tr('about.fact.handle')}</dt>
          <dd>
            <a href={profile.githubUrl} target="_blank" rel="noopener noreferrer">
              @{profile.handle}
            </a>
          </dd>
        </div>
        <div>
          <dt>{tr('about.fact.focus')}</dt>
          <dd>{profile.primaryLanguage}</dd>
        </div>
        <div>
          <dt>{tr('about.fact.goal')}</dt>
          <dd>{tr('about.fact.goalValue')}</dd>
        </div>
        <div>
          <dt>{tr('about.fact.open')}</dt>
          <dd>{tr('about.fact.openValue')}</dd>
        </div>
      </dl>
    </Section>
  );
}

const GROUP_KEY = {
  language: 'skills.group.language',
  data: 'skills.group.data',
  ml: 'skills.group.ml',
  tools: 'skills.group.tools',
} as const satisfies Record<SkillGroup, Key>;

export function Skills() {
  const { tr, lang } = useSettings();
  const { showSamples } = useApp();
  const visible = skills.filter((s) => !s.sample || showSamples);
  const groups = (Object.keys(GROUP_KEY) as SkillGroup[])
    .map((g) => ({ g, items: visible.filter((s) => s.group === g) }))
    .filter((x) => x.items.length > 0);
  return (
    <Section k={2} id="skills">
      <ScrambleHeading k={2} id="skills-title" text={tr('skills.title')} />
      <Reveal key={lang} k={2} text={tr('skills.lead')} />
      <div className="skillgrid">
        {groups.map(({ g, items }) => (
          <div key={g} className="skillgroup">
            <h3>{tr(GROUP_KEY[g])}</h3>
            <ul className="tags">
              {items.map((s) => (
                <li key={s.name} className="tag">
                  {s.name}
                  {s.sample && <SampleBadge />}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {visible.some((s) => s.sample) && <p className="note">{tr('skills.sampleNote')}</p>}
    </Section>
  );
}

export function Roadmap() {
  const { tr, lang } = useSettings();
  const { showSamples } = useApp();
  const items = roadmap.filter((r) => !r.sample || showSamples);
  return (
    <Section k={5} id="roadmap">
      <ScrambleHeading k={5} id="roadmap-title" text={tr('roadmap.title')} />
      <Reveal key={lang} k={5} text={tr('roadmap.lead')} />
      {items.length === 0 ? (
        <p className="note">{tr('roadmap.empty')}</p>
      ) : (
        <ol className="stages">
          {items.map((r, i) => (
            <li key={i} className="stage" data-status={r.status}>
              <span className="stage__pill">{tr(`roadmap.status.${r.status}` as Key)}</span>
              <span className="stage__title">{pick(lang, r.title)}</span>
              {r.sample && <SampleBadge />}
            </li>
          ))}
          <li className="stage stage--goal">
            <span className="stage__pill">{tr('roadmap.goal')}</span>
            <span className="stage__title">{tr('about.fact.goalValue')}</span>
          </li>
        </ol>
      )}
    </Section>
  );
}

export function Journey() {
  const { tr, lang } = useSettings();
  const { showSamples } = useApp();
  const items = timeline.filter((r) => !r.sample || showSamples);
  return (
    <Section k={7} id="journey">
      <ScrambleHeading k={7} id="journey-title" text={tr('journey.title')} />
      <Reveal key={lang} k={7} text={tr('journey.lead')} />
      {items.length === 0 ? (
        <p className="note">{tr('journey.empty')}</p>
      ) : (
        <ol className="graph">
          {items.map((it, i) => (
            <li key={i} className="commit">
              <span className="commit__node" aria-hidden="true" />
              <span className="commit__when">{it.when}</span>
              <span className="commit__title">
                {pick(lang, it.title)}
                {it.sample && <SampleBadge />}
              </span>
              {it.detail && <span className="commit__detail">{pick(lang, it.detail)}</span>}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function Contact() {
  const { tr, lang } = useSettings();
  const { openConsole, print } = useApp();
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onCopy = async () => {
    if (await copyText(`@${siteConfig.handle}`)) {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };
  return (
    <Section k={8} id="contact">
      <ScrambleHeading k={8} id="contact-title" text={tr('contact.title')} />
      <Reveal key={lang} k={8} text={tr('contact.lead')} />
      <ul className="channels">
        {contactChannels.map((c) => (
          <li key={c.id}>
            <a className="channel" href={c.href} target="_blank" rel="noopener noreferrer">
              <span className="channel__label">{c.label}</span>
              <span className="channel__value">{c.value}</span>
              <Icon name="external" size={16} />
            </a>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button type="button" className="btn btn--primary" onClick={() => void onCopy()}>
          <Icon name={copied ? 'check' : 'copy'} />
          {copied ? tr('contact.copied') : tr('contact.copy')}
        </button>
        <button type="button" className="btn" onClick={print}>
          <Icon name="printer" />
          {tr('contact.print')}
        </button>
        <button type="button" className="btn" onClick={openConsole}>
          <Icon name="terminal" />
          {tr('contact.console')}
        </button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {copied ? tr('contact.copied') : ''}
      </p>
      <p className="foot">
        {tr('contact.footer')} {new Date().getFullYear()} {profile.name}
      </p>
    </Section>
  );
}
