import type { FeaturedPhoto } from '../../shared/photoshare';

/** Weekly featured photos client (L3): same-origin /api, short timeouts, null when offline. */
async function call<T>(path: string, init?: RequestInit): Promise<T | null> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(path, { ...init, signal: ctl.signal });
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface FeaturedWeek {
  week: number;
  theme: string;
  featured: FeaturedPhoto[];
  last: { week: number; theme: string; featured: FeaturedPhoto[] };
}

export function fetchFeatured(): Promise<FeaturedWeek | null> {
  return call('/api/photos/featured');
}

export function submitPhoto(body: { id: string; week: number; score: number; name: string; thumb: string }): Promise<{ ok: boolean; pending?: boolean; error?: string } | null> {
  return call('/api/photos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
