import { normalizeBase } from './base';

/** Base path saat runtime (dari Vite, sudah dinormalisasi). */
export const BASE: string = normalizeBase(import.meta.env.BASE_URL);
