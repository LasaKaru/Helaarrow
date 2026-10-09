import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { RoomServer } from './rooms';
import { LeaderboardApi } from './leaderboard';
import { MapStore } from './maps';
import { MAX_MESSAGE_BYTES, type ServerMessage } from '../shared/protocol';

/**
 * HELARROW server: serves the built client from ./dist and hosts co-op
 * rooms over WebSocket at /ws. One process, deployable anywhere Node runs.
 */
const PORT = Number(process.env.PORT ?? 8787);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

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
};

const leaderboards = new LeaderboardApi();
const maps = new MapStore();

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    // Server browser and quick match (README §14.10).
    if (url.pathname === '/api/rooms' || url.pathname === '/api/match') {
      const mode = url.searchParams.get('mode') ?? undefined;
      const body = url.pathname === '/api/rooms' ? { rooms: rooms.list(mode) } : { code: rooms.match(mode ?? 'campaign') };
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
      return;
    }
    if (maps.handle(req, res, url)) return;
    if (!leaderboards.handle(req, res, url)) res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"not found"}');
    return;
  }
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.rooms.size }));
    return;
  }
  // Resolve inside dist only (no path traversal).
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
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
rooms.allowDedicated = process.env.DEDICATED !== '0';
// Dedicated rooms simulate at 20 Hz.
setInterval(() => rooms.tick(0.05), 50).unref?.();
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

server.listen(PORT, () => {
  console.log(`HELARROW server listening on http://localhost:${PORT} (ws: /ws)`);
});
