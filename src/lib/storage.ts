/** Akses localStorage yang aman: selalu dibungkus try/catch, tidak pernah melempar. */
const PREFIX = 'c3d:';

export function readString(key: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function writeString(key: string, value: string): void {
  try {
    window.localStorage.setItem(PREFIX + key, value);
  } catch {
    /* penyimpanan diblokir atau penuh: abaikan */
  }
}

export function readJson(key: string): unknown {
  const raw = readString(key);
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): void {
  writeString(key, JSON.stringify(value));
}
