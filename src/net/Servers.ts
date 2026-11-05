import { detectRegion, parseServers, pickServer, type ServerEntry } from '../../shared/regions';

/**
 * Which game server to play on (W4). A build can list servers in several
 * regions (VITE_GAME_SERVERS='[{"region":"eu-west","url":"https://eu.example"}, …]');
 * the client times /api/ping on each (a few seconds at most, cached for ten
 * minutes) and plays public games on the fastest, falling back to the one
 * nearest the player's region. With no list (the usual case for a self-hosted
 * or desktop game) everything stays on the page's own server.
 */
const SERVERS: ServerEntry[] = parseServers(import.meta.env?.VITE_GAME_SERVERS ?? '');

export interface ServerChoice {
  /** Base for HTTP requests ('' = this page's server). */
  http: string;
  /** WebSocket URL, or undefined for this page's server. */
  ws?: string;
  region: string | null;
  ping: number | null;
}

let cached: { at: number; region: string; choice: ServerChoice } | null = null;

async function timePing(url: string, timeoutMs: number): Promise<number | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const res = await fetch(`${url}/api/ping`, { signal: ctl.signal, cache: 'no-store' });
    if (!res.ok) return null;
    await res.json();
    return performance.now() - t0;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The player's region: their setting, or a guess from the time zone. */
export function playerRegion(setting: string): string {
  return setting && setting !== 'auto' ? setting : detectRegion();
}

/** Every configured server (for the settings screen). */
export function configuredServers(): readonly ServerEntry[] {
  return SERVERS;
}

/** The server to use for public play (quick match, the room list, hosting). */
export async function chooseServer(region: string, timeoutMs = 2500): Promise<ServerChoice> {
  if (!SERVERS.length) return { http: '', region: null, ping: null };
  if (cached && cached.region === region && performance.now() - cached.at < 600_000) return cached.choice;
  const pings = new Map<string, number>();
  await Promise.all(SERVERS.map(async (s) => {
    const ms = await timePing(s.url, timeoutMs);
    if (ms !== null) pings.set(s.url, ms);
  }));
  const pick = pickServer(SERVERS, pings, region)!;
  const choice: ServerChoice = { http: pick.url, ws: pick.url.replace(/^http/, 'ws') + '/ws', region: pick.region, ping: pings.has(pick.url) ? Math.round(pings.get(pick.url)!) : null };
  cached = { at: performance.now(), region, choice };
  return choice;
}
