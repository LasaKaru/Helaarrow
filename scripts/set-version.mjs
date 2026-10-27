// Stamp a release version into package.json and desktop/package.json (I1).
// Usage: node scripts/set-version.mjs v1.2.3   (or 1.2.3; defaults to $GITHUB_REF_NAME)
// The release workflow runs it after `npm ci`, so the installer, the in-game
// build id and the auto-updater all agree on the tag's version.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?$/;

/** "v1.2.3" → "1.2.3"; null when it is not a release version. */
export function parseVersion(raw) {
  const v = String(raw ?? '').trim().replace(/^v/, '');
  return SEMVER.test(v) ? v : null;
}

/** Replace the top-level "version" field, keeping the rest of the file as written. */
export function stampVersion(text, version) {
  let done = false;
  const out = text.replace(/^(\s{2}"version":\s*)"[^"]*"/m, (_, head) => {
    done = true;
    return `${head}"${version}"`;
  });
  if (!done) throw new Error('no top-level "version" field');
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const version = parseVersion(process.argv[2] ?? process.env.GITHUB_REF_NAME);
  if (!version) {
    console.error(`Not a release version: "${process.argv[2] ?? process.env.GITHUB_REF_NAME ?? ''}" (expected v1.2.3)`);
    process.exit(1);
  }
  for (const f of ['package.json', 'desktop/package.json']) {
    const p = path.join(root, f);
    fs.writeFileSync(p, stampVersion(fs.readFileSync(p, 'utf8'), version));
    console.log(`${f} → ${version}`);
  }
}
