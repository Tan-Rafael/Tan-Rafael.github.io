import { isSectionId } from '../data/sections';
import type { SectionId } from '../data/types';

export interface HashTarget {
  section: SectionId;
  /** Bagian sesudah garis miring, mis. slug proyek atau "python". */
  sub: string | null;
}

/** "#projects/neural-notes" -> { section: 'projects', sub: 'neural-notes' }; selain itu null. */
export function parseHash(hash: string): HashTarget | null {
  const raw = hash.replace(/^#\/?/, '').trim();
  if (!raw) return null;
  const [head, ...rest] = raw.split('/');
  const name = (head ?? '').toLowerCase();
  if (!isSectionId(name)) return null;
  let sub: string | null = rest.join('/') || null;
  if (sub) {
    try {
      sub = decodeURIComponent(sub);
    } catch {
      /* biarkan apa adanya */
    }
  }
  return { section: name, sub };
}

export function formatHash(section: SectionId, sub?: string | null): string {
  return sub ? `#${section}/${encodeURIComponent(sub)}` : `#${section}`;
}
