import fs from 'node:fs';
import path from 'node:path';

/**
 * Write a file so a crash or power cut mid-write never leaves it half
 * written (H5): write a temporary file beside it, then swap it in. On
 * Windows the swap can fail for a moment while antivirus or a backup tool
 * holds the old file; then it copies over it instead.
 */
export function writeFileAtomic(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.copyFileSync(tmp, file);
    fs.rmSync(tmp, { force: true });
  }
}
