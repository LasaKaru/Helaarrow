import { defineConfig } from 'vite';

// The game server (server/main.ts) listens on 8787. In development the Vite
// dev server proxies the WebSocket endpoint so the client can always connect
// to same-origin `/ws`, exactly like in production.
export default defineConfig({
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
