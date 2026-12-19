import { useCallback, useEffect, useState } from 'react';
import { siteConfig } from '../config/site';
import { BASE } from '../config/runtime';
import { browserFetch, browserStorage, idleState, loadGithub, loadingState, needsBackgroundRefresh, snapshotFetcher, type GhState } from '../services/github';

export interface GithubHook {
  state: GhState;
  reload(): void;
  /** Waktu (epoch ms) data dimuat, untuk label "x menit lalu". */
  loadedAt: number;
}

export function useGithub(): GithubHook {
  const [state, setState] = useState<GhState>(idleState);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [run] = useState(() => ({ n: 0 }));

  const load = useCallback(() => {
    const id = ++run.n;
    setState(loadingState);
    const common = { username: siteConfig.handle, fetchFn: browserFetch, storage: browserStorage() };
    void loadGithub({ ...common, snapshotFn: snapshotFetcher(BASE) }).then((st) => {
      if (id !== run.n) return;
      setState(st);
      setLoadedAt(Date.now());
      if (needsBackgroundRefresh(st, Date.now())) {
        // snapshot sudah agak tua: segarkan diam-diam lewat API langsung, tanpa mengubah tampilan bila gagal
        void loadGithub({ ...common, cacheTtlMs: 0 }).then((fresh) => {
          if (id === run.n && fresh.source === 'live' && fresh.data) {
            setState(fresh);
            setLoadedAt(Date.now());
          }
        });
      }
    });
  }, [run]);

  useEffect(() => {
    load();
    return () => {
      run.n++;
    };
  }, [load, run]);

  return { state, reload: load, loadedAt };
}
