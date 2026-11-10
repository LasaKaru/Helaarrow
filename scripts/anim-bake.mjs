// Bake authored animation clips onto Helarrow's rig (P1).
//   node scripts/anim-bake.mjs <folder with adventurer.glb and demon.glb>
// Mocap import (Phase 9): bake recorded clips from any common skeleton (Mixamo, Unreal / Rokoko, Rigify,
// BVH names; FBX and BVH converted to .glb in Blender first), replacing or adding clips by name:
//   node scripts/anim-bake.mjs --manifest mocap.json
//   mocap.json: { "sets": { "human": { "file": "session-01.glb", "clips": { "walk": "Walk_Loop", "death": "Take 012" } } } }
// Files are read relative to the manifest; clips not named keep their current bake.
// The models are Quaternius's CC0 characters (quaternius.com; the optimised copies in
// the npm package @netforge/asset-library-files, library/lowpoly). Only the sampled
// motion is kept: public/anim/clips.json. See docs/LOOK-AND-FEEL.md (P1, and Mocap import).
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifestAt = process.argv.indexOf('--manifest');
const manifestFile = manifestAt >= 0 ? path.resolve(process.argv[manifestAt + 1] ?? '') : null;
const src = manifestFile ? path.dirname(manifestFile) : path.resolve(process.argv[2] ?? '.');
const QUATERNIUS = {
  // Heroes, townsfolk, guards: the Adventurer.
  human: { file: 'adventurer.glb', clips: { idle: 'Idle', walk: 'Walk', run: 'Run', runBack: 'Run_Back', runLeft: 'Run_Left', runRight: 'Run_Right', death: 'Death', hit: 'HitRecieve', hit2: 'HitRecieve_2', roll: 'Roll', punch: 'Punch_Right', kick: 'Kick_Right', slash: 'Sword_Slash', wave: 'Wave', interact: 'Interact' } },
  // Yakshas: the Demon's heavier gait.
  ogre: { file: 'demon.glb', clips: { idle: 'Idle', walk: 'Walk', run: 'Run', death: 'Death', hit: 'HitReact', punch: 'Punch', weapon: 'Weapon', land: 'Jump_Land' } },
};
let SETS = QUATERNIUS;
let manifest = null;
if (manifestFile) {
  const { checkManifest } = await import('../shared/rignames.ts');
  manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const bad = checkManifest(manifest);
  if (bad.length) {
    for (const b of bad) console.error(`✗ ${b}`);
    process.exit(1);
  }
  SETS = manifest.sets;
}
const server = await createServer({ root: path.join(here, 'anim-bake'), server: { port: 5195, strictPort: true, fs: { allow: [path.resolve(here, '..'), src] } }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto('http://localhost:5195/');
  await page.waitForFunction(() => window.ready === true);
  const dest = path.resolve(here, '..', 'public/anim/clips.json');
  // A mocap manifest replaces or adds the clips it names and keeps every other clip as baked before.
  const out = manifest && fs.existsSync(dest) ? JSON.parse(fs.readFileSync(dest, 'utf8')) : { version: 1, source: 'Quaternius (CC0 1.0), via @netforge/asset-library-files', sets: {} };
  if (manifest) out.mocap = { ...(out.mocap ?? {}), ...Object.fromEntries(Object.entries(manifest.sets).map(([set, spec]) => [set, { file: spec.file, source: spec.source ?? '', clips: Object.keys(spec.clips) }])) };
  for (const [set, spec] of Object.entries(SETS)) {
    const url = `/@fs${path.join(src, spec.file)}`;
    const r = await page.evaluate((s) => window.bake(s), { url, clips: spec.clips });
    const meta = r._meta;
    console.log(`${set}: H=${meta.H.toFixed(3)} arm=${meta.armLen.toFixed(3)} ankleErr=${meta.ankleErr.toFixed(3)}`);
    delete r._meta;
    // Round to 3 decimals: plenty for poses, and it keeps the file small.
    for (const c of Object.values(r)) c.frames = c.frames.map((f) => f.map((v) => Math.round(v * 1000) / 1000));
    out.sets[set] = { ...(manifest ? out.sets[set] ?? {} : {}), ...r };
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, JSON.stringify(out));
  console.log(`wrote ${dest} (${(fs.statSync(dest).size / 1024).toFixed(0)} KB)`);
} finally {
  await browser.close();
  await server.close();
}
