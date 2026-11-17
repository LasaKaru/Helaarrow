// Release QA: serve the build from a sub-folder, as web portals (itch.io, CrazyGames…) host games, and check it boots and
// finds every file there (nothing asked of the site root, nothing missing, no page errors).
//   npm run build && npm run test:release:subpath
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
const dist = path.resolve(process.argv[2] || 'dist'), prefix = '/games/helarrow/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const missing = [];
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (!u.startsWith(prefix)) { missing.push(u); res.writeHead(404); return res.end(); }
  let f = path.join(dist, u.slice(prefix.length) || 'index.html');
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { missing.push(u); res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(5197);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
await pg.goto(`http://localhost:5197${prefix}?nointro`);
let booted = false;
try { await pg.waitForFunction(() => window.helarrow !== undefined, null, { timeout: 90000 }); booted = true; } catch {}
await pg.waitForTimeout(3000);
const outside = [...new Set(missing.filter((m) => !m.startsWith(prefix)))];
const ok = booted && !outside.length && !missing.length && !errs.length;
console.log(`${ok ? '✓' : '✗'} boots from a sub-folder`, JSON.stringify({ booted, outside: [...new Set(missing.filter((m) => !m.startsWith(prefix)))].slice(0, 12), notFound: [...new Set(missing.filter((m) => m.startsWith(prefix)))].slice(0, 8), errors: errs.slice(0, 3) }));
await browser.close();
srv.close();
process.exit(ok ? 0 : 1);
