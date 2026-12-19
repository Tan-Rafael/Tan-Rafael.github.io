/**
 * Inti data GitHub: tipe, normalisasi, agregasi, dan pengambilan data publik.
 * Murni TypeScript tanpa API browser (fetch disuntikkan), jadi dipakai bersama oleh
 * aplikasi (browser) dan skrip snapshot (Node, scripts/fetch-github.ts).
 */

export interface GhUser {
  login: string;
  name: string | null;
  bio: string | null;
  avatarUrl: string;
  followers: number;
  following: number;
  publicRepos: number;
  createdAt: string | null;
  htmlUrl: string;
}

export interface GhRepo {
  name: string;
  fullName: string;
  description: string | null;
  url: string;
  homepage: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  pushedAt: string | null;
  createdAt: string | null;
  fork: boolean;
  archived: boolean;
}

export interface LangStat {
  name: string;
  repos: number;
  /** 0..1 dari repo yang punya bahasa utama. */
  share: number;
}

export interface GhActivity {
  /** 12 minggu, tiap minggu 7 hari (Minggu sampai Sabtu). */
  weeks: number[][];
  total: number;
  source: 'contributions' | 'events';
  /** Hari pertama dan terakhir (YYYY-MM-DD, UTC). */
  from: string;
  to: string;
}

export interface GhData {
  user: GhUser;
  repos: GhRepo[];
  languages: LangStat[];
  totals: { repos: number; stars: number; forks: number };
  activity: GhActivity | null;
  generatedAt: string;
}

export type GhErrorKind = 'network' | 'http' | 'parse' | 'notfound' | 'ratelimit';

export class GhError extends Error {
  readonly kind: GhErrorKind;
  readonly status: number | undefined;
  /** Epoch ms kapan batas laju dibuka lagi (bila diketahui). */
  readonly resetAt: number | null;
  constructor(kind: GhErrorKind, message: string, status?: number, resetAt: number | null = null) {
    super(message);
    this.name = 'GhError';
    this.kind = kind;
    this.status = status;
    this.resetAt = resetAt;
  }
}

/* ---------- pembaca JSON yang aman ---------- */

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function normalizeUser(raw: unknown): GhUser {
  if (!isRec(raw) || !str(raw.login)) throw new GhError('parse', 'Respons pengguna GitHub tidak valid');
  const login = str(raw.login) as string;
  return {
    login,
    name: str(raw.name),
    bio: str(raw.bio),
    avatarUrl: str(raw.avatar_url) ?? '',
    followers: num(raw.followers),
    following: num(raw.following),
    publicRepos: num(raw.public_repos),
    createdAt: str(raw.created_at),
    htmlUrl: str(raw.html_url) ?? `https://github.com/${login}`,
  };
}

export function normalizeRepos(raw: unknown): GhRepo[] {
  if (!Array.isArray(raw)) throw new GhError('parse', 'Respons daftar repo GitHub tidak valid');
  const out: GhRepo[] = [];
  for (const r of raw) {
    if (!isRec(r)) continue;
    const name = str(r.name);
    if (!name) continue;
    const topics = Array.isArray(r.topics) ? r.topics.filter((t): t is string => typeof t === 'string') : [];
    out.push({
      name,
      fullName: str(r.full_name) ?? name,
      description: str(r.description),
      url: str(r.html_url) ?? '',
      homepage: str(r.homepage),
      language: str(r.language),
      topics,
      stars: num(r.stargazers_count),
      forks: num(r.forks_count),
      pushedAt: str(r.pushed_at),
      createdAt: str(r.created_at),
      fork: r.fork === true,
      archived: r.archived === true,
    });
  }
  return out;
}

/* ---------- agregasi ---------- */

/** Repo milik sendiri: bukan fork. */
export const ownRepos = (repos: readonly GhRepo[]): GhRepo[] => repos.filter((r) => !r.fork);

export function aggregateLanguages(repos: readonly GhRepo[], limit = 8): LangStat[] {
  const counts = new Map<string, number>();
  for (const r of ownRepos(repos)) if (r.language) counts.set(r.language, (counts.get(r.language) ?? 0) + 1);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (total === 0) return [];
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, n]) => ({ name, repos: n, share: n / total }));
}

export function aggregateTotals(repos: readonly GhRepo[]): GhData['totals'] {
  const own = ownRepos(repos);
  return {
    repos: own.length,
    stars: own.reduce((a, r) => a + r.stars, 0),
    forks: own.reduce((a, r) => a + r.forks, 0),
  };
}

/* ---------- aktivitas 12 minggu ---------- */

const DAY = 86_400_000;
const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Awal hari (UTC) dari timestamp. */
const startOfDay = (ms: number): number => Math.floor(ms / DAY) * DAY;

/**
 * Susun 12 minggu (Minggu sampai Sabtu) yang berakhir pada minggu yang memuat `now`.
 * `counts` memetakan YYYY-MM-DD ke jumlah aktivitas.
 */
export function buildWeeks(counts: ReadonlyMap<string, number>, now: number, weeks = 12): GhActivity {
  const today = startOfDay(now);
  const dow = new Date(today).getUTCDay(); // 0 = Minggu
  const lastWeekStart = today - dow * DAY;
  const firstStart = lastWeekStart - (weeks - 1) * 7 * DAY;
  const grid: number[][] = [];
  let total = 0;
  for (let w = 0; w < weeks; w++) {
    const col: number[] = [];
    for (let d = 0; d < 7; d++) {
      const day = firstStart + (w * 7 + d) * DAY;
      const v = day > today ? 0 : (counts.get(isoDay(day)) ?? 0);
      total += v;
      col.push(v);
    }
    grid.push(col);
  }
  return { weeks: grid, total, source: 'events', from: isoDay(firstStart), to: isoDay(today) };
}

const COUNTED_EVENTS = new Set([
  'PushEvent',
  'PullRequestEvent',
  'PullRequestReviewEvent',
  'IssuesEvent',
  'IssueCommentEvent',
  'CreateEvent',
  'ForkEvent',
  'ReleaseEvent',
]);

/** Aktivitas dari /users/:u/events/public (maksimal sekitar 90 hari terakhir). */
export function activityFromEvents(raw: unknown, now: number): GhActivity | null {
  if (!Array.isArray(raw)) return null;
  const counts = new Map<string, number>();
  for (const e of raw) {
    if (!isRec(e)) continue;
    const type = str(e.type);
    const at = str(e.created_at);
    if (!type || !at || !COUNTED_EVENTS.has(type)) continue;
    const t = Date.parse(at);
    if (!Number.isFinite(t)) continue;
    let weight = 1;
    if (type === 'PushEvent' && isRec(e.payload)) {
      const size = num(e.payload.size);
      weight = size > 0 ? size : Array.isArray(e.payload.commits) ? Math.max(1, e.payload.commits.length) : 1;
    }
    const key = isoDay(t);
    counts.set(key, (counts.get(key) ?? 0) + weight);
  }
  return buildWeeks(counts, now);
}

export interface ContributionDay {
  date: string;
  count: number;
}

/** Aktivitas dari kalender kontribusi GraphQL (hanya tersedia dengan token, mis. di GitHub Actions). */
export function activityFromContributions(days: readonly ContributionDay[], now: number): GhActivity {
  const counts = new Map<string, number>();
  for (const d of days) counts.set(d.date, d.count);
  const a = buildWeeks(counts, now);
  return { ...a, source: 'contributions' };
}

/* ---------- batas laju ---------- */

export interface RateInfo {
  remaining: number | null;
  /** Epoch ms ketika kuota dipulihkan. */
  resetAt: number | null;
}

export function parseRateLimit(headers: { get(name: string): string | null }, now: number): RateInfo {
  const rem = headers.get('x-ratelimit-remaining');
  const reset = headers.get('x-ratelimit-reset');
  const retry = headers.get('retry-after');
  let resetAt: number | null = null;
  if (reset && /^\d+$/.test(reset)) resetAt = Number(reset) * 1000;
  else if (retry && /^\d+$/.test(retry)) resetAt = now + Number(retry) * 1000;
  return { remaining: rem !== null && /^\d+$/.test(rem) ? Number(rem) : null, resetAt };
}

/* ---------- pengambilan data ---------- */

export type FetchFn = (input: string, init?: { headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

export interface LiveOptions {
  username: string;
  fetchFn: FetchFn;
  apiBase?: string;
  now?: number;
  /** Hanya untuk skrip Node/Actions. Jangan pernah dipakai di kode browser. */
  token?: string;
  maxRepoPages?: number;
  extraHeaders?: Record<string, string>;
}

async function getJson(fetchFn: FetchFn, url: string, headers: Record<string, string>, now: number): Promise<unknown> {
  let res: Awaited<ReturnType<FetchFn>>;
  try {
    res = await fetchFn(url, { headers });
  } catch (e) {
    throw new GhError('network', e instanceof Error ? e.message : 'Jaringan gagal');
  }
  if (!res.ok) {
    const rate = parseRateLimit(res.headers, now);
    if (res.status === 429 || (res.status === 403 && (rate.remaining === 0 || rate.resetAt !== null))) {
      throw new GhError('ratelimit', 'Batas laju GitHub API tercapai', res.status, rate.resetAt);
    }
    if (res.status === 404) throw new GhError('notfound', 'Pengguna GitHub tidak ditemukan', 404);
    throw new GhError('http', `GitHub API membalas ${res.status}`, res.status);
  }
  try {
    return await res.json();
  } catch {
    throw new GhError('parse', 'Balasan GitHub bukan JSON yang valid', res.status);
  }
}

export function buildData(user: GhUser, repos: GhRepo[], activity: GhActivity | null, now: number): GhData {
  const sorted = [...repos].sort((a, b) => (b.pushedAt ?? '').localeCompare(a.pushedAt ?? ''));
  return {
    user,
    repos: sorted,
    languages: aggregateLanguages(sorted),
    totals: aggregateTotals(sorted),
    activity,
    generatedAt: new Date(now).toISOString(),
  };
}

/** Ambil pengguna, repo, dan peristiwa publik. Peristiwa bersifat opsional: kegagalannya tidak menggagalkan hasil. */
export async function fetchLive(opts: LiveOptions): Promise<GhData> {
  const now = opts.now ?? Date.now();
  const base = (opts.apiBase ?? 'https://api.github.com').replace(/\/$/, '');
  const u = encodeURIComponent(opts.username);
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', ...(opts.extraHeaders ?? {}) };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const user = normalizeUser(await getJson(opts.fetchFn, `${base}/users/${u}`, headers, now));

  const repos: GhRepo[] = [];
  const pages = Math.max(1, opts.maxRepoPages ?? 2);
  for (let page = 1; page <= pages; page++) {
    const batch = normalizeRepos(
      await getJson(opts.fetchFn, `${base}/users/${u}/repos?per_page=100&sort=pushed&type=owner&page=${page}`, headers, now),
    );
    repos.push(...batch);
    if (batch.length < 100) break;
  }

  let activity: GhActivity | null = null;
  try {
    activity = activityFromEvents(await getJson(opts.fetchFn, `${base}/users/${u}/events/public?per_page=100`, headers, now), now);
  } catch (e) {
    // Batas laju di tahap ini tetap dilaporkan lewat data repo yang sudah ada; aktivitas boleh kosong.
    if (e instanceof GhError && e.kind === 'ratelimit') activity = null;
  }
  return buildData(user, repos, activity, now);
}

/** Kalender kontribusi (GraphQL). Hanya dipanggil dari skrip dengan token. */
export async function fetchContributionDays(opts: {
  username: string;
  token: string;
  fetchFn: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
    ok: boolean;
    status: number;
    json(): Promise<unknown>;
  }>;
  apiBase?: string;
}): Promise<ContributionDay[]> {
  const base = (opts.apiBase ?? 'https://api.github.com').replace(/\/$/, '');
  const query =
    'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}';
  const res = await opts.fetchFn(`${base}/graphql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${opts.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: opts.username } }),
  });
  if (!res.ok) throw new GhError('http', `GraphQL membalas ${res.status}`, res.status);
  const body = await res.json();
  const weeks = isRec(body) && isRec(body.data) && isRec(body.data.user) ? body.data.user : null;
  const cal =
    weeks && isRec(weeks.contributionsCollection) && isRec(weeks.contributionsCollection.contributionCalendar)
      ? weeks.contributionsCollection.contributionCalendar
      : null;
  if (!cal || !Array.isArray(cal.weeks)) throw new GhError('parse', 'Kalender kontribusi tidak ditemukan');
  const days: ContributionDay[] = [];
  for (const w of cal.weeks) {
    if (!isRec(w) || !Array.isArray(w.contributionDays)) continue;
    for (const d of w.contributionDays) {
      if (isRec(d) && str(d.date)) days.push({ date: str(d.date) as string, count: num(d.contributionCount) });
    }
  }
  return days;
}

/** Validasi bentuk data (snapshot atau cache) sebelum dipercaya. */
export function isGhData(v: unknown): v is GhData {
  if (!isRec(v) || !isRec(v.user) || !Array.isArray(v.repos) || !isRec(v.totals)) return false;
  if (typeof v.user.login !== 'string' || typeof v.generatedAt !== 'string') return false;
  if (!Array.isArray(v.languages)) return false;
  if (!Number.isFinite(Date.parse(v.generatedAt))) return false;
  if (v.activity !== null && v.activity !== undefined) {
    if (!isRec(v.activity) || !Array.isArray(v.activity.weeks)) return false;
  }
  return v.repos.every((r) => isRec(r) && typeof r.name === 'string');
}
