/**
 * Adaptor GitHub untuk browser. Urutan sumber data:
 *   1. cache localStorage yang masih segar (TTL singkat)
 *   2. snapshot yang dibuat saat build (data/github.json, tanpa batas laju)
 *   3. GitHub REST API publik (tanpa token)
 *   4. data lama dari cache/snapshot bila langkah 3 gagal (ditandai stale)
 *   5. keadaan error / ratelimited / empty yang ditampilkan jujur oleh UI
 * Semua ketergantungan (fetch, storage, waktu) disuntikkan supaya mudah diuji.
 */
import { siteConfig } from '../config/site';
import {
  GhError,
  fetchLive,
  isGhData,
  type FetchFn,
  type GhData,
  type GhErrorKind,
} from './githubCore';

export type GhStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error' | 'ratelimited';
export type GhSource = 'cache' | 'snapshot' | 'live' | 'none';

export interface GhState {
  status: GhStatus;
  data: GhData | null;
  source: GhSource;
  /** true bila data yang ditampilkan lebih tua dari batas segar karena sumber baru gagal. */
  stale: boolean;
  error: { kind: GhErrorKind; message: string; status?: number } | null;
  /** Epoch ms pemulihan batas laju, bila diketahui. */
  resetAt: number | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface LoadOptions {
  username?: string;
  fetchFn: FetchFn;
  /** Mengambil snapshot statis; mengembalikan null bila tidak ada. */
  snapshotFn?: () => Promise<unknown | null>;
  storage?: StorageLike | null;
  now?: number;
  cacheTtlMs?: number;
  snapshotMaxAgeMs?: number;
  apiBase?: string;
}

export const idleState: GhState = { status: 'idle', data: null, source: 'none', stale: false, error: null, resetAt: null };
export const loadingState: GhState = { ...idleState, status: 'loading' };

const cacheKey = (u: string) => `gh3d:v1:${u.toLowerCase()}`;

function readCache(storage: StorageLike | null | undefined, user: string): { savedAt: number; data: GhData } | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(cacheKey(user));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const rec = parsed as { savedAt?: unknown; data?: unknown };
    if (typeof rec.savedAt !== 'number' || !isGhData(rec.data)) return null;
    return { savedAt: rec.savedAt, data: rec.data };
  } catch {
    return null;
  }
}

function writeCache(storage: StorageLike | null | undefined, user: string, data: GhData, now: number): void {
  if (!storage) return;
  try {
    storage.setItem(cacheKey(user), JSON.stringify({ savedAt: now, data }));
  } catch {
    // Storage penuh atau diblokir: abaikan, cache hanya bonus.
  }
}

const age = (data: GhData, now: number): number => now - Date.parse(data.generatedAt);

function ready(data: GhData, source: GhSource, stale: boolean): GhState {
  return {
    status: data.repos.some((r) => !r.fork) ? 'ready' : 'empty',
    data,
    source,
    stale,
    error: null,
    resetAt: null,
  };
}

export async function loadGithub(opts: LoadOptions): Promise<GhState> {
  const user = opts.username ?? siteConfig.handle;
  const now = opts.now ?? Date.now();
  const cacheTtl = opts.cacheTtlMs ?? siteConfig.github.cacheTtlMs;
  const snapMax = opts.snapshotMaxAgeMs ?? siteConfig.github.snapshotMaxAgeMs;

  const cached = readCache(opts.storage, user);
  if (cached && now - cached.savedAt < cacheTtl && cached.data.user.login.toLowerCase() === user.toLowerCase()) {
    return ready(cached.data, 'cache', false);
  }

  let snapshot: GhData | null = null;
  if (opts.snapshotFn) {
    try {
      const raw = await opts.snapshotFn();
      if (isGhData(raw) && raw.user.login.toLowerCase() === user.toLowerCase()) snapshot = raw;
    } catch {
      snapshot = null;
    }
  }
  if (snapshot && age(snapshot, now) < snapMax) {
    writeCache(opts.storage, user, snapshot, now);
    return ready(snapshot, 'snapshot', false);
  }

  try {
    const data = await fetchLive({ username: user, fetchFn: opts.fetchFn, now, apiBase: opts.apiBase ?? siteConfig.apiBase });
    writeCache(opts.storage, user, data, now);
    return ready(data, 'live', false);
  } catch (e) {
    const err = e instanceof GhError ? e : new GhError('network', e instanceof Error ? e.message : 'Gagal memuat data');
    // Data lama lebih berguna daripada layar error: pilih yang paling baru.
    const fallbacks = [snapshot, cached?.data ?? null].filter((d): d is GhData => d !== null);
    fallbacks.sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt));
    const old = fallbacks[0];
    if (old) {
      const st = ready(old, snapshot && old === snapshot ? 'snapshot' : 'cache', true);
      return { ...st, error: { kind: err.kind, message: err.message, status: err.status }, resetAt: err.resetAt };
    }
    return {
      status: err.kind === 'ratelimit' ? 'ratelimited' : 'error',
      data: null,
      source: 'none',
      stale: false,
      error: { kind: err.kind, message: err.message, status: err.status },
      resetAt: err.resetAt,
    };
  }
}

/** Pembungkus fetch browser agar cocok dengan FetchFn. */
export const browserFetch: FetchFn = (input, init) => fetch(input, init);

export function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Ambil data/github.json relatif ke base path. 404 atau isi bukan JSON dianggap "tidak ada". */
export function snapshotFetcher(baseUrl: string, fetchFn: FetchFn = browserFetch): () => Promise<unknown | null> {
  return async () => {
    try {
      const res = await fetchFn(`${baseUrl}data/github.json`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  };
}

/** Apakah snapshot cukup tua sehingga layak disegarkan diam-diam lewat API langsung. */
export function needsBackgroundRefresh(state: GhState, now: number, refreshAfterMs = siteConfig.github.refreshAfterMs): boolean {
  return state.source === 'snapshot' && state.data !== null && age(state.data, now) > refreshAfterMs;
}
