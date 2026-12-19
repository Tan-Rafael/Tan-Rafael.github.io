/**
 * Membuat snapshot data GitHub untuk situs: public/data/github.json (bentuk GhData, dibaca browser lewat
 * snapshotFetcher). Dengan snapshot, halaman tampil seketika dan tidak menghabiskan batas 60 permintaan/jam
 * per IP milik pengunjung; data langsung dari API tetap dipakai untuk menyegarkan bila snapshot sudah tua.
 *
 * Pakai:
 *   npm run data:github                          (pengguna dari src/config/site.ts)
 *   npm run data:github -- --user Nama --out public/data/github.json --pages 2 --strict
 * Token (opsional): variabel lingkungan GITHUB_TOKEN atau GH_TOKEN, mis. dari GitHub Actions. Token TIDAK dibaca dari
 * argumen baris perintah, tidak pernah dicetak, dan tidak pernah ditulis ke berkas. Dengan token, kalender kontribusi
 * (GraphQL) dipakai untuk grafik aktivitas; tanpa token, aktivitas diperkirakan dari peristiwa publik.
 *
 * Kegagalan sementara (jaringan, batas laju, 5xx) tidak menggagalkan build: snapshot lama dipertahankan dan situs
 * memakai API langsung. Pengguna yang tidak ditemukan (salah ketik) selalu gagal. --strict menggagalkan semua kegagalan.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { siteConfig } from '../src/config/site.ts';
import { activityFromContributions, fetchContributionDays, fetchLive, GhError, isGhData, type GhData } from '../src/services/githubCore.ts';

export type HttpFn = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<unknown> }>;

export interface RunOptions {
  user: string;
  out: string;
  apiBase: string;
  /** Hanya dari lingkungan. Jangan pernah dari argumen. */
  token?: string;
  strict: boolean;
  maxRepoPages: number;
  now?: number;
  fetchFn?: HttpFn;
}

export interface RunResult {
  status: 'written' | 'kept' | 'failed';
  exitCode: 0 | 1;
  message: string;
  data?: GhData;
}

const defaultFetch: HttpFn = (url, init) => fetch(url, init);

export async function run(opts: RunOptions): Promise<RunResult> {
  const now = opts.now ?? Date.now();
  const http = opts.fetchFn ?? defaultFetch;
  const notes: string[] = [];
  try {
    const data = await fetchLive({
      username: opts.user,
      fetchFn: http,
      apiBase: opts.apiBase,
      now,
      token: opts.token,
      maxRepoPages: opts.maxRepoPages,
      extraHeaders: { 'User-Agent': 'portfolio-snapshot-script', 'X-GitHub-Api-Version': '2022-11-28' },
    });

    if (opts.token) {
      try {
        const days = await fetchContributionDays({ username: opts.user, token: opts.token, fetchFn: http, apiBase: opts.apiBase });
        if (days.length) data.activity = activityFromContributions(days, now);
        else notes.push('kalender kontribusi kosong; memakai peristiwa publik');
      } catch (e) {
        notes.push(`kalender kontribusi gagal (${e instanceof Error ? e.message : 'tak dikenal'}); memakai peristiwa publik`);
      }
    }

    if (!isGhData(data)) throw new GhError('parse', 'Data yang diambil tidak lolos validasi bentuk');
    const text = `${JSON.stringify(data, null, 2)}\n`;
    if (opts.token && text.includes(opts.token)) throw new Error('Token muncul di data keluaran; penulisan dibatalkan.');

    const out = path.resolve(opts.out);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const tmp = `${out}.tmp-${process.pid}`;
    try {
      fs.writeFileSync(tmp, text);
      fs.renameSync(tmp, out);
    } finally {
      if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
    }

    const act = data.activity ? `${data.activity.total} aktivitas (${data.activity.source})` : 'tanpa aktivitas';
    const how = opts.token ? 'dengan token' : 'tanpa token (REST publik)';
    return {
      status: 'written',
      exitCode: 0,
      data,
      message: [`Snapshot ditulis: ${path.relative(process.cwd(), out) || out} (${data.repos.length} repo, ${data.languages.length} bahasa, ${act}, ${(text.length / 1024).toFixed(1)} KB, ${how}).`, ...notes.map((n) => `Catatan: ${n}.`)].join('\n'),
    };
  } catch (e) {
    const kind = e instanceof GhError ? e.kind : 'network';
    const reason = e instanceof Error ? e.message : 'galat tak dikenal';
    const exists = fs.existsSync(path.resolve(opts.out));
    const fatal = opts.strict || kind === 'notfound';
    const tail = fatal ? '' : exists ? ' Snapshot lama dipertahankan.' : ' Tidak ada snapshot; situs akan memakai API langsung di browser.';
    return {
      status: exists ? 'kept' : 'failed',
      exitCode: fatal ? 1 : 0,
      message: `Gagal mengambil data GitHub untuk ${opts.user} (${kind}): ${reason}.${tail}`,
    };
  }
}

export function parseArgs(argv: string[], env: Record<string, string | undefined>): RunOptions {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i > -1 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined;
  };
  const pages = Number(get('--pages') ?? siteConfig.github.maxRepoPages);
  return {
    user: get('--user') ?? siteConfig.handle,
    out: get('--out') ?? 'public/data/github.json',
    apiBase: get('--api-base') ?? siteConfig.apiBase,
    token: env.GITHUB_TOKEN || env.GH_TOKEN || undefined,
    strict: argv.includes('--strict'),
    maxRepoPages: Number.isFinite(pages) && pages >= 1 ? Math.floor(pages) : 2,
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const result = await run(parseArgs(process.argv.slice(2), process.env));
  (result.exitCode === 0 ? console.log : console.error)(result.message);
  process.exit(result.exitCode);
}
