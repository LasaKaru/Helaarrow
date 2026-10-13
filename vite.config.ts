import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const version = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

// The game server (server/main.ts) listens on 8787. In development the Vite
// dev server proxies the WebSocket endpoint so the client can always connect
// to same-origin `/ws`, exactly like in production.
export default defineConfig({
  // Build id for error reports (README §22).
  define: { __BUILD__: JSON.stringify(`${version}+${new Date().toISOString().slice(0, 10)}`) },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/ws': { target: 'ws://localhost:8787', ws: true },
      '/api': { target: 'http://localhost:8787' },
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'] },
      },
    },
  },
});
