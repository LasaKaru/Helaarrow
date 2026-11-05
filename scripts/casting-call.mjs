// Casting human voice actors (Phase 9): the casting call and one booklet per role.
//   npx tsx scripts/casting-call.mjs              → voice/casting/casting-call.md and voice/casting/roles/<role>.md
// Built from the same script and line ids as the neural voices (shared/voicescript.ts), so a delivered
// take named <id>.wav (or .ogg) drops straight into public/voice/<lang>/ (then run `npm run voice:check`).
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { voiceScript } from '../shared/voicescript.ts';
import { castFor, isVillain } from '../shared/casting.ts';
import { bookletMarkdown, castingCallMarkdown, roleFile, rolesFrom } from '../shared/castingcall.ts';

const root = new URL('../', import.meta.url);
const dir = new URL('voice/casting/', root);
rmSync(new URL('roles/', dir), { recursive: true, force: true });
mkdirSync(new URL('roles/', dir), { recursive: true });

const script = voiceScript();
const roles = rolesFrom(script, (s) => castFor(s), isVillain);
writeFileSync(new URL('casting-call.md', dir), castingCallMarkdown(roles));
for (const r of roles) {
  const lines = script.filter((l) => l.speaker === r.speaker);
  writeFileSync(new URL(`roles/${roleFile(r.speaker)}.md`, dir), bookletMarkdown(r, lines));
}
console.log(`${roles.length} roles, ${script.length} lines → voice/casting/`);
