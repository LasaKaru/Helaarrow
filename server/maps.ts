import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import { decodeMap, encodeMap, mapId } from '../shared/maps';
import { writeFileAtomic } from './fsutil';
import { clientIp } from './security';

interface StoredMap {
  id: string;
  code: string;
  name: string;
  author: string;
  zone: number;
  props: number;
  plays: number;
  created: number;
}

/**
 * Map Workshop (README §17.2):
 *   POST /api/maps { code }        → { id }   (validated, re-encoded, de-duplicated)
 *   GET  /api/maps?sort=top|new    → { maps: [...] }
 *   GET  /api/maps/:id             → { code, ... }
 *   POST /api/maps/:id/play        → { plays }
 * Stored as a JSON file (MAPS_FILE, default ./data/maps.json), rate limited per address.
 */
export class MapStore {
  private readonly maps = new Map<string, StoredMap>();
  private readonly hits = new Map<string, number[]>();
  private dirty = false;

  constructor(private readonly file = process.env.MAPS_FILE ?? path.resolve('data', 'maps.json'), private readonly now: () => number = Date.now) {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as StoredMap[];
      for (const m of raw) if (m && typeof m.id === 'string' && decodeMap(m.code)) this.maps.set(m.id, m);
    } catch {
      // First run.
    }
    setInterval(() => this.flush(), 20_000).unref();
  }

  publish(code: string): { id: string } | { error: string } {
    const map = decodeMap(code);
    if (!map) return { error: 'invalid map code' };
    if (map.props.length === 0) return { error: 'empty map' };
    // Re-encode so only validated content is stored.
    const clean = encodeMap(map);
    const id = mapId(clean);
    if (!this.maps.has(id)) {
      if (this.maps.size >= 5000) return { error: 'workshop is full' };
      this.maps.set(id, { id, code: clean, name: map.name, author: map.author, zone: map.zone, props: map.props.length, plays: 0, created: this.now() });
      this.dirty = true;
    }
    return { id };
  }

  list(sort: string): Omit<StoredMap, 'code'>[] {
    const all = [...this.maps.values()].sort((a, b) => (sort === 'new' ? b.created - a.created : b.plays - a.plays || b.created - a.created));
    return all.slice(0, 50).map(({ code: _code, ...rest }) => rest);
  }

  get(id: string): StoredMap | undefined {
    return this.maps.get(id);
  }

  play(id: string): number | null {
    const m = this.maps.get(id);
    if (!m) return null;
    m.plays++;
    this.dirty = true;
    return m.plays;
  }

  private allow(ip: string, limit: number): boolean {
    const t = this.now();
    const list = (this.hits.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= limit) return false;
    list.push(t);
    this.hits.set(ip, list);
    if (this.hits.size > 5000) this.hits.clear();
    return true;
  }

  handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
    const json = (code: number, body: unknown): true => {
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
      return true;
    };
    const ip = clientIp(req);
    if (url.pathname === '/api/maps' && req.method === 'GET') return json(200, { maps: this.list(url.searchParams.get('sort') ?? 'top') });
    if (url.pathname === '/api/maps' && req.method === 'POST') {
      if (!this.allow(ip, 6)) return json(429, { error: 'slow down' });
      let body = '';
      req.on('data', (c: Buffer) => {
        body += c.toString();
        if (body.length > 64_000) req.destroy();
      });
      req.on('end', () => {
        let code = '';
        try {
          code = String((JSON.parse(body) as { code?: unknown }).code ?? '');
        } catch {
          code = '';
        }
        const r = this.publish(code);
        json('error' in r ? 400 : 200, r);
      });
      return true;
    }
    const m = /^\/api\/maps\/([a-z0-9]{1,12})(\/play)?$/.exec(url.pathname);
    if (m) {
      if (m[2] && req.method === 'POST') {
        if (!this.allow(ip, 30)) return json(429, { error: 'slow down' });
        const plays = this.play(m[1]);
        return plays === null ? json(404, { error: 'not found' }) : json(200, { plays });
      }
      const map = this.get(m[1]);
      return map ? json(200, map) : json(404, { error: 'not found' });
    }
    return false;
  }

  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      writeFileAtomic(this.file, JSON.stringify([...this.maps.values()]));
    } catch (e) {
      console.warn('map store save failed', e);
    }
  }
}
