// Writes desktop/steam/achievements.json and .csv: the rows to enter on the
// Steamworks partner site (API name, display name, description, hidden,
// progress stat). Run: npx tsx scripts/steam-achievements.mjs
import { writeFileSync } from 'node:fs';
import { steamManifest } from '../shared/steam.ts';

const rows = steamManifest();
writeFileSync(new URL('../desktop/steam/achievements.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n');
const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
const csv = ['api_name,name,description,hidden,progress_stat,goal', ...rows.map((r) => [r.apiName, r.name, r.description, r.hidden ? 1 : 0, r.stat ?? '', r.goal].map(esc).join(','))].join('\n');
writeFileSync(new URL('../desktop/steam/achievements.csv', import.meta.url), csv + '\n');
console.log(`${rows.length} achievements written to desktop/steam/`);
