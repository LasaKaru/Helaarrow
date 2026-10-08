import type { BoardId, ScoreEntry } from '../../shared/challenges';

/** Leaderboard client (README §16.2): same-origin /api, short timeouts, null when offline. */
async function call<T>(path: string, init?: RequestInit): Promise<T | null> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(path, { ...init, signal: ctl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export function fetchBoard(board: BoardId): Promise<{ board: BoardId; period: string; entries: ScoreEntry[] } | null> {
  return call(`/api/leaderboard?board=${encodeURIComponent(board)}`);
}

export function submitScore(board: BoardId, name: string, hero: string, score: number): Promise<{ rank: number; best: number } | null> {
  return call('/api/score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ board, name, hero, score }) });
}
