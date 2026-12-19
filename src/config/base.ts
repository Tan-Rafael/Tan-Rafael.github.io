/** Normalisasi base path: selalu diawali dan diakhiri "/". Murni, aman dipakai di vite.config.ts. */
export function normalizeBase(input: string | undefined | null): string {
  let b = (input ?? '/').trim();
  if (b === '' || b === '.' || b === './') return '/';
  if (!b.startsWith('/')) b = '/' + b;
  if (!b.endsWith('/')) b += '/';
  return b.replace(/\/{2,}/g, '/');
}

/** Gabungkan base path dengan path relatif aset. */
export function withBase(path: string, base: string): string {
  return normalizeBase(base) + path.replace(/^\/+/, '');
}
