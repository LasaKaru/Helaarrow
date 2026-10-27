// Prepare the desktop build: bundle the game server for Node (CommonJS) and
// copy the built web client next to it. Run after `npm run build`.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const desktop = path.join(root, 'desktop');
await build({
  entryPoints: [path.join(root, 'server', 'app.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile: path.join(desktop, 'app-server.cjs'),
  logLevel: 'info',
});
const web = path.join(desktop, 'web');
fs.rmSync(web, { recursive: true, force: true });
// The web build to bundle: dist (full game) or dist-demo (the Steam demo, F50).
fs.cpSync(path.join(root, process.argv[2] ?? 'dist'), web, { recursive: true });
console.log('desktop/ ready: cd desktop && npm install && npm start');
