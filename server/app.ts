import { ClanApi } from './clans';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { RoomServer, type Conn } from './rooms';
export { SteamRelayHost, BYE, RELAY_TIMEOUT } from './steamRelay';
export { PROTOCOL_VERSION } from '../shared/protocol';
import { LeaderboardApi } from './leaderboard';
import { MapStore } from './maps';
import { TelemetrySink } from './telemetry';
import { CommunityGoals } from './community';
import { PhotoBoard } from './photos';
import { MAX_MESSAGE_BYTES, PROTOCOL_VERSION, type RoomListing, type ServerMessage } from '../shared/protocol';
import { isRegion } from '../shared/regions';
import { clientIp, originAllowed, securityHeaders } from './security';

export interface ServerOptions {
  /** 0 picks a free port. */
  port: number;
  /** Built client directory (dist). */
  root: string;
  /** Where leaderboards and Workshop maps are stored. */
  dataDir?: string;
  /** Interface to bind (desktop builds use 127.0.0.1 unless LAN hosting). */
  host?: string;
  dedicated?: boolean;
}

/** Connection limits on the co-op socket (security audit); each can be set from the environment. */
export const SOCKET_LIMITS = {
  /** Open sockets from one address (a household or a LAN party shares one). */
  perAddress: Number(process.env.MAX_CONN_PER_IP ?? 16),
  /** Open sockets on this server. */
  total: Number(process.env.MAX_CONNECTIONS ?? 4000),
};

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
};

/**
 * HELARROW server: serves the built client and hosts co-op rooms over
 * WebSocket at /ws, plus the leaderboard, room browser and Workshop APIs.
 * Used by the standalone server (main.ts) and the desktop build.
 */
export interface RunningServer {
  port: number;
  close: () => void;
  /**
   * Stop taking new rooms and answer the health check with 503 (a load balancer then sends new
   * players elsewhere); resolves once every room has emptied, or after `maxMs`.
   */
  drain: (maxMs?: number) => Promise<void>;
  /** Open a room-server connection that is not a WebSocket (Steam relay co-op, L1). */
  attach: (conn: Conn) => { receive(raw: unknown): void; close(): void };
}

/** The other servers behind the same load balancer (PEERS=http://game-b:8787,...), for the shared room list. */
function peers(): string[] {
  return (process.env.PEERS ?? '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter((s) => /^https?:\/\/[\w.-]+(:\d+)?$/.test(s));
}

/** Rooms on the peer servers (each asked for its own only), within 800 ms; a silent peer is skipped. */
async function peerRooms(mode?: string): Promise<RoomListing[]> {
  const q = `/api/rooms?local=1${mode ? `&mode=${encodeURIComponent(mode)}` : ''}`;
  const lists = await Promise.all(peers().map(async (p) => {
    try {
      const r = await fetch(p + q, { signal: AbortSignal.timeout(800) });
      const b = (await r.json()) as { rooms?: unknown };
      return Array.isArray(b.rooms) ? (b.rooms as RoomListing[]).filter((x) => x && typeof x.code === 'string' && typeof x.players === 'number').slice(0, 50) : [];
    } catch {
      return [];
    }
  }));
  return lists.flat();
}

export function startServer(opts: ServerOptions): Promise<RunningServer> {
  const root = path.resolve(opts.root);
  const dataDir = opts.dataDir ?? path.resolve('data');
  const leaderboards = new LeaderboardApi(process.env.LEADERBOARD_FILE ?? path.join(dataDir, 'leaderboards.json'));
  const clans = new ClanApi(process.env.CLANS_FILE ?? path.join(dataDir, 'clans.json'));
  const maps = new MapStore(process.env.MAPS_FILE ?? path.join(dataDir, 'maps.json'));
  const telemetry = new TelemetrySink(process.env.TELEMETRY_DIR ?? path.join(dataDir, 'telemetry'));
  // Live-event community goals (L1).
  /** The region this server stands in (REGION=eu-west…), for clients choosing between servers (W4). */
  const serverRegion = isRegion(process.env.REGION) ? process.env.REGION : null;
  const community = new CommunityGoals(process.env.COMMUNITY_FILE ?? path.join(dataDir, 'community.json'));
  community.start();
  // Weekly featured photos (L3).
  const photos = new PhotoBoard(process.env.PHOTOS_FILE ?? path.join(dataDir, 'photos.json'));

  const server = http.createServer((req, res) => {
    // Security headers on every answer; the page itself also gets its Content Security Policy below.
    for (const [k, v] of Object.entries(securityHeaders(false))) res.setHeader(k, v);
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://localhost');
    } catch {
      res.writeHead(400).end();
      return;
    }
    // The crash dashboard (Q1): an admin page served by the telemetry sink.
    if (url.pathname === '/admin/crashes' && telemetry.handle(req, res, url)) return;
    if (url.pathname === '/admin/photos' && photos.handle(req, res, url)) return;
    if (url.pathname.startsWith('/api/')) {
      // Server browser and quick match (README §14.10).
      // Public, read-only and cross-origin (W4): a game page can ask several regional servers which is closest.
      const open = { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' };
      if (url.pathname === '/api/rooms' || url.pathname === '/api/match') {
        const mode = url.searchParams.get('mode') ?? undefined;
        const region = url.searchParams.get('region') ?? undefined;
        const lang = url.searchParams.get('lang') ?? undefined;
        // Several servers behind one load balancer (PEERS): the browser and quick match see every server's
        // rooms, not just this one's. A peer asked with ?local=1 answers for itself only (no loops).
        void (url.searchParams.has('local') ? Promise.resolve([]) : peerRooms(mode)).then((theirs) => {
          const seen = new Set<string>();
          const all = [...rooms.list(mode), ...theirs].filter((r) => !seen.has(r.code) && !!seen.add(r.code)).sort((a, b) => b.players - a.players).slice(0, 50);
          const body = url.pathname === '/api/rooms' ? { rooms: all } : { code: rooms.match(mode ?? 'campaign', region, lang, all) };
          res.writeHead(200, open).end(JSON.stringify(body));
        });
        return;
      }
      // Which region this server is in and how busy (W4); the client times the round trip.
      if (url.pathname === '/api/ping') {
        res.writeHead(200, open).end(JSON.stringify({ region: serverRegion, rooms: rooms.rooms.size, protocol: PROTOCOL_VERSION }));
        return;
      }
      if (maps.handle(req, res, url)) return;
      if (clans.handle(req, res, url)) return;
      if (telemetry.handle(req, res, url)) return;
      if (community.handle(req, res, url)) return;
      if (photos.handle(req, res, url)) return;
      if (!leaderboards.handle(req, res, url)) res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"not found"}');
      return;
    }
    // Health check for a load balancer: 503 while draining, so it stops sending new players here.
    if (url.pathname === '/health') {
      res.writeHead(rooms.draining ? 503 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: !rooms.draining, draining: rooms.draining, rooms: rooms.rooms.size, sockets: wss.clients.size }));
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    // Resolve inside dist only (no path traversal).
    let rel: string;
    try {
      rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    } catch {
      // A malformed %-escape must answer 400, not throw out of the request handler (H5).
      res.writeHead(400).end();
      return;
    }
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep) && file !== root) {
      res.writeHead(403).end();
      return;
    }
    const serve = (p: string): void => {
      const ext0 = path.extname(p);
      // Videos stream in ranges (the player seeks and starts before the whole file is read; the desktop build
      // serves them from inside the app the same way).
      if (ext0 === '.webm' || ext0 === '.mp4') {
        fs.stat(p, (err, st) => {
          if (err || !st.isFile()) {
            res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
            return;
          }
          const head = { 'content-type': MIME[ext0], 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
          const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
          if (!m || (m[1] === '' && m[2] === '')) {
            res.writeHead(200, { ...head, 'content-length': String(st.size) });
            if (req.method === 'HEAD') return void res.end();
            fs.createReadStream(p).on('error', () => res.destroy()).pipe(res);
            return;
          }
          let start = m[1] === '' ? Math.max(0, st.size - Number(m[2])) : Number(m[1]);
          let end = m[1] !== '' && m[2] !== '' ? Number(m[2]) : st.size - 1;
          end = Math.min(end, st.size - 1);
          if (!(start <= end) || start >= st.size) {
            res.writeHead(416, { 'content-range': `bytes */${st.size}` }).end();
            return;
          }
          start = Math.max(0, start);
          res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': String(end - start + 1) });
          if (req.method === 'HEAD') return void res.end();
          fs.createReadStream(p, { start, end }).on('error', () => res.destroy()).pipe(res);
        });
        return;
      }
      fs.readFile(p, (err, data) => {
        if (err) {
          res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
          return;
        }
        const ext = path.extname(p);
        res.writeHead(200, {
          ...(ext === '.html' ? securityHeaders(true) : {}),
          'content-type': MIME[ext] ?? 'application/octet-stream',
          'cache-control': p.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
        });
        res.end(data);
      });
    };
    fs.stat(file, (err, st) => serve(!err && st.isFile() ? file : path.join(root, 'index.html')));
  });

  const rooms = new RoomServer();
  rooms.allowDedicated = opts.dedicated ?? process.env.DEDICATED !== '0';
  // Dedicated rooms simulate at 20 Hz.
  const tick = setInterval(() => rooms.tick(0.05), 50);
  tick.unref?.();
  // Slow or stalled requests cannot hold connections open for minutes (slowloris).
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  const perAddress = new Map<string, number>();
  const wss = new WebSocketServer({
    server, path: '/ws', maxPayload: MAX_MESSAGE_BYTES,
    // Refused before the upgrade: too many sockets, too many from one address, or a browser origin not on the list.
    verifyClient: (info: { origin: string; req: http.IncomingMessage }, done: (ok: boolean, code?: number, msg?: string) => void) => {
      if (!originAllowed(info.origin)) return done(false, 403, 'origin not allowed');
      if (wss.clients.size >= SOCKET_LIMITS.total) return done(false, 503, 'server full');
      if ((perAddress.get(clientIp(info.req)) ?? 0) >= SOCKET_LIMITS.perAddress) return done(false, 429, 'too many connections');
      done(true);
    },
  });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    const ip = clientIp(req);
    perAddress.set(ip, (perAddress.get(ip) ?? 0) + 1);
    let counted = true;
    const uncount = (): void => {
      if (!counted) return;
      counted = false;
      const n = (perAddress.get(ip) ?? 1) - 1;
      if (n <= 0) perAddress.delete(ip);
      else perAddress.set(ip, n);
    };
    const member = rooms.connect({
      send: (msg: ServerMessage) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
      close: () => ws.close(),
    });
    member.ip = ip;
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(data.toString());
      } catch {
        return;
      }
      rooms.handle(member, parsed);
    });
    ws.on('close', () => {
      uncount();
      rooms.disconnect(member);
    });
    ws.on('error', () => {
      uncount();
      rooms.disconnect(member);
    });
  });

  return new Promise((resolve, reject) => {
    // A port already in use must reject (the desktop shell then picks another), not throw an unhandled 'error' (H5).
    server.once('error', (e) => {
      clearInterval(tick);
      wss.close();
      reject(e);
    });
    server.listen(opts.port, opts.host, () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : opts.port;
      resolve({
        port,
        drain: (maxMs = 600_000) => new Promise<void>((done) => {
          rooms.draining = true;
          const start = Date.now();
          const check = setInterval(() => {
            if (rooms.rooms.size === 0 || Date.now() - start > maxMs) {
              clearInterval(check);
              done();
            }
          }, 1000);
        }),
        attach: (conn) => {
          const member = rooms.connect(conn);
          return { receive: (raw) => rooms.handle(member, raw), close: () => rooms.disconnect(member) };
        },
        close: () => {
          clearInterval(tick);
          leaderboards.flush();
          maps.flush();
          community.stop();
          wss.close();
          server.close();
        },
      });
    });
  });
}
