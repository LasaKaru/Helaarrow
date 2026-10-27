// Windows compatibility checks (H5) over the repository and the built game.
// Usage: node scripts/qa-windows.mjs [extra dirs…]  (exits 1 on problems)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;
const BAD_CHARS = /[<>:"|?*\u0000-\u001f]/;
// Where a Steam install puts files that are not inside app.asar: the longest likely prefix.
const INSTALL_PREFIX = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\HELARROW\\resources\\app.asar.unpacked\\';
const MAX_PATH = 260;

/** Problems with a list of relative paths (forward slashes). */
export function checkPaths(files) {
  const problems = [];
  const lower = new Map();
  let longest = '';
  for (const f of files) {
    for (const part of f.split('/')) {
      const stem = part.split('.')[0];
      if (RESERVED.test(stem)) problems.push(`reserved name on Windows: ${f}`);
      if (BAD_CHARS.test(part)) problems.push(`character Windows forbids: ${f}`);
      if (/[ .]$/.test(part)) problems.push(`ends with a space or dot (Windows drops it): ${f}`);
    }
    const key = f.toLowerCase();
    const other = lower.get(key);
    if (other && other !== f) problems.push(`differ only by case (one overwrites the other on Windows): ${other} / ${f}`);
    lower.set(key, f);
    if (f.length > longest.length) longest = f;
  }
  const worst = INSTALL_PREFIX.length + longest.length;
  if (worst > MAX_PATH) problems.push(`path too long for Windows once installed (${worst} > ${MAX_PATH}): ${longest}`);
  return { problems, longest, worst };
}

/** Desktop and server code patterns that break only on Windows. */
export function checkCode(name, text) {
  const problems = [];
  if (/process\.env\.HOME\b/.test(text)) problems.push(`${name}: process.env.HOME is not set on Windows (use os.homedir() or app.getPath)`);
  if (/startsWith\([^)]*\+\s*['"`]\/['"`]\)/.test(text)) problems.push(`${name}: path check with a hard-coded '/' (use path.sep)`);
  if (/\.split\(['"`]\/['"`]\)\.pop\(\)/.test(text) && /__dirname|filename|path/.test(text)) problems.push(`${name}: splitting a file path on '/' (use path.basename)`);
  if (/['"`]\/tmp\//.test(text)) problems.push(`${name}: /tmp does not exist on Windows (use os.tmpdir())`);
  if (/import\.meta\.url\)?\.pathname/.test(text)) problems.push(`${name}: URL.pathname is not a Windows path ("/C:/…", %20 for spaces; use fileURLToPath)`);
  if (/[`'"]file:\/\/\$\{/.test(text)) problems.push(`${name}: building a file:// URL by hand fails on Windows (use pathToFileURL)`);
  return problems;
}

function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  const sets = [['repository', tracked]];
  for (const d of ['dist', ...process.argv.slice(2)]) {
    const abs = path.resolve(root, d);
    if (fs.existsSync(abs)) sets.push([d, walk(abs)]);
  }
  let bad = 0;
  for (const [name, files] of sets) {
    const r = checkPaths(files);
    console.log(`${name}: ${files.length} files, longest installed path ${r.worst} chars (${r.longest})`);
    for (const p of r.problems) console.log(`  ✗ ${p}`);
    bad += r.problems.length;
  }
  for (const f of tracked.filter((f) => f !== 'scripts/qa-windows.mjs' && /^(desktop\/[^/]+\.cjs|server\/.*\.ts|scripts\/[^/]+\.mjs|tests\/desktop\/[^/]+\.mjs)$/.test(f))) {
    for (const p of checkCode(f, fs.readFileSync(path.join(root, f), 'utf8'))) {
      console.log(`  ✗ ${p}`);
      bad++;
    }
  }
  console.log(bad ? `${bad} Windows problem(s)` : '✓ no Windows path or code problems');
  process.exit(bad ? 1 : 0);
}
