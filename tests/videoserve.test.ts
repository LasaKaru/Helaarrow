import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/app';

describe('the game server streams videos (the desktop build serves the same way)', () => {
  it('answers ranges with 206, the whole file with 200, and a range past the end with 416', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-video-'));
    fs.mkdirSync(path.join(dir, 'video'));
    const bytes = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256));
    fs.writeFileSync(path.join(dir, 'video', 'intro.webm'), bytes);
    const srv = await startServer({ port: 0, root: dir, dataDir: dir, host: '127.0.0.1', dedicated: false });
    try {
      const url = `http://127.0.0.1:${srv.port}/video/intro.webm`;
      const all = await fetch(url);
      expect(all.status).toBe(200);
      expect(all.headers.get('content-type')).toBe('video/webm');
      expect(all.headers.get('accept-ranges')).toBe('bytes');
      expect((await all.arrayBuffer()).byteLength).toBe(1000);
      const part = await fetch(url, { headers: { range: 'bytes=100-199' } });
      expect(part.status).toBe(206);
      expect(part.headers.get('content-range')).toBe('bytes 100-199/1000');
      const body = Buffer.from(await part.arrayBuffer());
      expect(body.length).toBe(100);
      expect(body[0]).toBe(100);
      const tail = await fetch(url, { headers: { range: 'bytes=-50' } });
      expect(tail.status).toBe(206);
      expect(tail.headers.get('content-range')).toBe('bytes 950-999/1000');
      const open = await fetch(url, { headers: { range: 'bytes=900-' } });
      expect((await open.arrayBuffer()).byteLength).toBe(100);
      const past = await fetch(url, { headers: { range: 'bytes=5000-6000' } });
      expect(past.status).toBe(416);
    } finally {
      srv.close();
    }
  });
});
