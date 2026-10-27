import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './app';

/** Standalone HELARROW server: `npm start` (PORT, DEDICATED, LEADERBOARD_FILE, MAPS_FILE). */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
void startServer({ port: Number(process.env.PORT ?? 8787), root }).catch((e: Error) => {
  console.error(`Could not start the server: ${e.message}`);
  process.exit(1);
}).then((r) => {
  if (!r) return;
  const { port } = r;
  console.log(`HELARROW server listening on http://localhost:${port} (ws: /ws)`);
});
