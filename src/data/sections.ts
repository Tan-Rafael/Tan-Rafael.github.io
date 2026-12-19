import type { SectionId } from './types';

export const SECTION_IDS: readonly SectionId[] = [
  'hero',
  'about',
  'skills',
  'projects',
  'github',
  'roadmap',
  'arcade',
  'journey',
  'contact',
] as const;

export function sectionIndex(id: string): number {
  return SECTION_IDS.indexOf(id as SectionId);
}

export function isSectionId(id: string): id is SectionId {
  return sectionIndex(id) >= 0;
}

/** Sisi panel teks: indeks genap di kiri, ganjil di kanan (objek 3D mengisi sisi lawannya). */
export function panelSide(index: number): 'left' | 'right' {
  return index % 2 === 0 ? 'left' : 'right';
}
