export type Lang = 'id' | 'en';
export type L10n = Readonly<Record<Lang, string>>;

/** Item yang bertanda sample=true tampil dengan label "contoh" dan bisa disembunyikan lewat siteConfig.showSamples. */
export interface Sampleable {
  sample?: boolean;
}

export type SectionId =
  | 'hero'
  | 'about'
  | 'skills'
  | 'projects'
  | 'github'
  | 'roadmap'
  | 'arcade'
  | 'journey'
  | 'contact';

export type SkillGroup = 'language' | 'data' | 'ml' | 'tools';
export interface Skill extends Sampleable {
  name: string;
  group: SkillGroup;
}

export type RoadmapStatus = 'done' | 'now' | 'next' | 'later';
export interface RoadmapItem extends Sampleable {
  title: L10n;
  status: RoadmapStatus;
}

export interface TimelineItem extends Sampleable {
  /** Tahun atau rentang, mis. "2025". */
  when: string;
  title: L10n;
  detail?: L10n;
}

export interface Project extends Sampleable {
  id: string;
  title: string;
  description: L10n | string | null;
  url: string | null;
  homepage?: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  pushedAt: string | null;
  pinned: boolean;
  origin: 'github' | 'manual' | 'sample';
}

export interface ContactChannel {
  id: string;
  label: string;
  value: string;
  href: string;
}
