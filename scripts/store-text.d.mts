export interface StoreText { steamLanguage: string; short: string; about: string; features: string[] }
export const STORE_TEXT_DIR: string;
export const SHORT_MAX: number;
export function loadStoreText(dir?: string): Record<string, StoreText>;
export function checkStoreText(t: StoreText, en?: StoreText): string[];
export function steamMarkup(t: StoreText, heading?: string): string;
