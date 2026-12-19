import { createContext, useContext } from 'react';
import type { Project, SectionId } from '../data/types';
import type { GithubHook } from './useGithub';

export type ArcadeTab = 'snake' | 'python';

export interface AppApi {
  projects: readonly Project[];
  gh: GithubHook;
  openProject(p: Project): void;
  arcadeTab: ArcadeTab;
  setArcadeTab(t: ArcadeTab): void;
  openConsole(): void;
  goTo(id: SectionId): void;
  print(): void;
  showSamples: boolean;
}

export const AppContext = createContext<AppApi | null>(null);

export function useApp(): AppApi {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp harus dipakai di dalam AppContext.Provider');
  return v;
}
