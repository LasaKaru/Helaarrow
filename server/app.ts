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
import { MAX_MESSAGE_BYTES, PROTOCOL_VERSION, type ServerMessage } from '../shared/protocol';
import { isRegion } from '../shared/regions';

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
  /** Open a room-server connection that is not a WebSocket (Steam relay co-op, L1). */
  attach: (conn: Conn) => { receive(raw: unknown): void; close(): void };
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
    const url = new URL(req.url ?? '/', 'http://localhost');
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
        const body = url.pathname === '/api/rooms' ? { rooms: rooms.list(mode) } : { code: rooms.match(mode ?? 'campaign', region, lang) };
        res.writeHead(200, open).end(JSON.stringify(body));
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
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, rooms: rooms.rooms.size }));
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
      fs.readFile(p, (err, data) => {
        if (err) {
          res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
          return;
        }
        const ext = path.extname(p);
        res.writeHead(200, {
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
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MESSAGE_BYTES });

  wss.on('connection', (ws: WebSocket) => {
    const member = rooms.connect({
      send: (msg: ServerMessage) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
      close: () => ws.close(),
    });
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
    ws.on('close', () => rooms.disconnect(member));
    ws.on('error', () => rooms.disconnect(member));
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
