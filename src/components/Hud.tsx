import { SECTION_IDS } from '../data/sections';
import type { SectionId } from '../data/types';
import type { Key } from '../i18n';
import { useSettings } from '../state/settings';

const nk = (id: SectionId): Key => `nav.${id}` as Key;

export function Hud({ active, goTo }: { active: number; goTo: (id: SectionId) => void }) {
  const { tr } = useSettings();
  const cur = SECTION_IDS[active] as SectionId;
  return (
    <>
      <div className="progress" aria-hidden="true">
        <i />
      </div>
      <nav className="dots" aria-label={tr('nav.label')}>
        <ol>
          {SECTION_IDS.map((id, i) => (
            <li key={id}>
              <a href={`#${id}`} className="dots__a" aria-current={i === active ? 'location' : undefined} onClick={(e) => (e.preventDefault(), goTo(id))} data-testid={`nav-${id}`}>
                <span className="dots__label">{tr(nk(id))}</span>
                <span className="dots__dot" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <p className="readout" aria-hidden="true">
        {tr('hud.dimension')} {String(active + 1).padStart(2, '0')}/09 <b>{tr(nk(cur))}</b>
      </p>
    </>
  );
}
