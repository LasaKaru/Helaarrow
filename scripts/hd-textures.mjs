// The HD texture pack (R2): scanned CC0 ground textures from Poly Haven for the
// Living World's Painted and Realistic looks.
//
//   node scripts/hd-textures.mjs [--res 1k|2k] [--out public/hd]
//
// For each slot (grass, soil, rock, sand) it asks Poly Haven's public API for
// its textures, picks the most downloaded one whose tags fit the slot, saves
// its colour map, and writes public/hd/manifest.json (with each picture's
// source and licence). Poly Haven's assets are CC0: free to ship, credit
// welcome. Run it on a machine that can reach polyhaven.com; the game uses
// the pack when public/hd/manifest.json exists, and the procedural ground
// otherwise. For Steam, ship public/hd as its own optional depot.
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, d) => (args.includes(name) ? args[args.indexOf(name) + 1] : d);
const res = opt('--res', '1k');
const out = path.resolve(opt('--out', 'public/hd'));
const API = 'https://api.polyhaven.com';
const UA = { headers: { 'user-agent': 'helarrow-hd-pack/1.0' } };

/** What each slot looks for in an asset's tags and name, best first; and what it must not be. */
export const SLOTS = {
  grass: { want: ['grass', 'meadow', 'lawn'], avoid: ['dry', 'dead', 'snow'] },
  soil: { want: ['soil', 'mud', 'dirt', 'ground'], avoid: ['snow', 'wet', 'tiles'] },
  rock: { want: ['rock', 'cliff', 'stone'], avoid: ['wall', 'brick', 'tiles', 'floor', 'paving'] },
  sand: { want: ['sand', 'beach', 'coast'], avoid: ['snow', 'wet'] },
};

/** The best asset for a slot from Poly Haven's list ({ id: { name, tags, categories, download_count } }). */
export function pickAsset(assets, slot) {
  const { want, avoid } = SLOTS[slot];
  const words = (a) => [...(a.tags ?? []), ...(a.categories ?? []), ...(a.name ?? '').toLowerCase().split(/\W+/)].map((w) => String(w).toLowerCase());
  const scored = Object.entries(assets)
    .map(([id, a]) => {
      const w = words(a);
      if (avoid.some((x) => w.includes(x))) return null;
      const rank = want.findIndex((x) => w.includes(x));
      return rank < 0 ? null : { id, rank, downloads: a.download_count ?? 0 };
    })
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank || b.downloads - a.downloads);
  return scored[0]?.id ?? null;
}

async function json(url) {
  const r = await fetch(url, UA);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const assets = await json(`${API}/assets?t=textures`);
  const manifest = { source: 'Poly Haven (polyhaven.com)', licence: 'CC0 1.0', resolution: res, slots: {}, credits: {} };
  for (const slot of Object.keys(SLOTS)) {
    const id = pickAsset(assets, slot);
    if (!id) {
      console.warn(`✗ ${slot}: nothing suitable found`);
      continue;
    }
    const files = await json(`${API}/files/${id}`);
    const url = files?.Diffuse?.[res]?.jpg?.url ?? files?.diffuse?.[res]?.jpg?.url;
    if (!url) {
      console.warn(`✗ ${slot}: ${id} has no ${res} colour map`);
      continue;
    }
    const r = await fetch(url, UA);
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    const file = `${slot}.jpg`;
    fs.writeFileSync(path.join(out, file), Buffer.from(await r.arrayBuffer()));
    manifest.slots[slot] = file;
    manifest.credits[slot] = { asset: id, name: assets[id].name, page: `https://polyhaven.com/a/${id}` };
    console.log(`✓ ${slot}: ${assets[id].name} (${id})`);
  }
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`\n${Object.keys(manifest.slots).length} textures in ${out}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exit(1); });
