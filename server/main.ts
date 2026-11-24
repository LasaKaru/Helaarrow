import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './app';

/**
 * Standalone HELARROW server: `npm start`.
 * Environment: PORT, HOST, DEDICATED, LEADERBOARD_FILE, MAPS_FILE, and the security and load-balancing
 * settings in docs/SECURITY-AUDIT.md (TRUST_PROXY, INSTANCE, MAX_CONN_PER_IP, DRAIN_SECONDS...).
 *
 * On SIGTERM (a deploy, or the load balancer taking this instance out) the server drains: the health
 * check answers 503 so no new players are sent here, games in progress play on, and it exits once the
 * last room empties or DRAIN_SECONDS (default 600) have passed. A second SIGTERM, or SIGINT, exits at once.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
void startServer({ port: Number(process.env.PORT ?? 8787), root, host: process.env.HOST || undefined }).catch((e: Error) => {
  console.error(`Could not start the server: ${e.message}`);
  process.exit(1);
}).then((r) => {
  if (!r) return;
  const { port } = r;
  console.log(`HELARROW server listening on http://localhost:${port} (ws: /ws)`);
  let draining = false;
  process.on('SIGTERM', () => {
    if (draining) process.exit(0);
    draining = true;
    const seconds = Number(process.env.DRAIN_SECONDS ?? 600);
    console.log(`Draining: no new rooms; exiting when the last room empties (at most ${seconds} s).`);
    void r.drain(seconds * 1000).then(() => {
      r.close();
      process.exit(0);
    });
  });
  process.on('SIGINT', () => {
    r.close();
    process.exit(0);
  });
});
