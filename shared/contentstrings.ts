/**
 * Every string of the game's content that is translated as a whole (F46):
 * mission text, NPC roles, achievements and the lore codex, plus the
 * names and descriptions the game's systems show (items, quarry, coats,
 * village projects, ascension rules, raid affixes, photo themes, disasters,
 * curses, Wardens, camps, villages and the regulars' stories). The language
 * packs in src/i18n/content/ map each of these English strings to its
 * translation; tests/content-i18n.test.ts checks they are complete.
 */
import { MISSIONS } from './missions';
import { ACHIEVEMENTS } from './achievements';
import { CODEX, CODEX_CATEGORIES } from './codex';
import { ITEMS } from './items';
import { QUARRY } from './hunting';
import { COATS } from './taming';
import { VPROJECTS } from './villagebuild';
import { RULES } from './ascension';
import { AFFIXES } from './bossraid';
import { THEMES } from './photocontest';
import { DISASTERS } from './disasters';
import { CURSES } from './modifiers';
import { CAMPS } from './outposts';
import { VILLAGES } from './terrain';
import { ZONES } from './zones';
import { REGULAR_DEFS, FRIEND_TEXT } from './regulars';
import { FEATURES } from './onboarding';
import { FACTIONS, MERC_COMPANIES, ROLE_DEFS, FACTION_TEXT } from './factions';
import { FORT_TEXT, WARLORDS, fortName } from './forts';
import { GATHERING_TEXT, SIEGE_TEXT } from './command';
import { STRONGHOLD_TEXT } from './stronghold';
import { HUSBANDRY_TEXT } from './breeding';
import { TOURNAMENT_TEXT } from './tournament';
import { RAIDPLAN_TEXT } from './raidplan';
import { GUN_TEXT } from './firearms';
import { BATTLE_TEXT } from './fieldbattle';

/** Labels the content screens add around that text. */
export const CONTENT_LABELS = ['Achievements', 'Codex', 'Achievement unlocked', 'Secret achievement', 'Keep playing to reveal it.', 'You can do it!'] as const;

export function contentStrings(): { missions: string[]; achievements: string[]; codex: string[]; systems: string[] } {
  const missions = new Set<string>(), achievements = new Set<string>(), codex = new Set<string>(), systems = new Set<string>();
  for (const z of Object.values(MISSIONS)) {
    for (const n of z.npcs) missions.add(n.role);
    for (const m of z.missions) {
      for (const s of [m.title, m.pitch, m.objective, m.done]) missions.add(s);
      for (const c of m.clues ?? []) missions.add(c.text);
      for (const s of m.suspects ?? []) missions.add(s.alibi);
      for (const s of m.shots ?? []) missions.add(s.name);
    }
  }
  for (const a of ACHIEVEMENTS) {
    achievements.add(a.name);
    achievements.add(a.text);
  }
  for (const l of CONTENT_LABELS) achievements.add(l);
  for (const c of CODEX) {
    codex.add(c.title);
    codex.add(c.text);
    codex.add(c.hint);
  }
  for (const [, l] of CODEX_CATEGORIES) codex.add(l);
  const add = (...xs: (string | undefined)[]): void => { for (const x of xs) if (x) systems.add(x); };
  for (const it of Object.values(ITEMS)) add(it.name, it.description);
  // Hunting and taming text uses the names in lower case ("Tracking a wild boar").
  for (const q of Object.values(QUARRY)) add(q.name, q.name.toLowerCase());
  for (const list of Object.values(COATS)) for (const [coat] of list) add(coat);
  add('horse', 'elephant');
  for (const v of VPROJECTS) add(v.name, v.verb, v.perk);
  for (const r of RULES) add(r.name, r.text);
  for (const a of AFFIXES) add(a.name, a.text);
  for (const th of THEMES) add(th.name, th.text);
  for (const d of Object.values(DISASTERS)) add(d.title, d.hook, d.objective);
  for (const c of CURSES) add(c.name, c.text);
  for (const z of Object.values(ZONES)) add(z.bossName.split(',')[0]);
  for (const c of CAMPS) add(c.name);
  for (const list of Object.values(VILLAGES)) for (const v of list) add(v.name);
  for (const f of Object.values(FEATURES)) add(f.title, f.text);
  for (const f of Object.values(FACTIONS)) add(f.name, f.lore);
  for (const m of Object.values(MERC_COMPANIES)) add(m.name);
  for (const r of Object.values(ROLE_DEFS)) add(r.name);
  add(...FACTION_TEXT);
  add(...FORT_TEXT, 'Forts', 'Workers at their trades');
  add(...SIEGE_TEXT);
  add(...GATHERING_TEXT);
  add(...STRONGHOLD_TEXT);
  add(...HUSBANDRY_TEXT);
  add(...TOURNAMENT_TEXT);
  add(...RAIDPLAN_TEXT);
  add(...GUN_TEXT);
  add(...BATTLE_TEXT);
  add(...FRIEND_TEXT);
  for (const [z, w] of Object.entries(WARLORDS)) if (w) add(w.name, w.title, w.lore, fortName(Number(z)));
  for (const r of Object.values(REGULAR_DEFS)) {
    add(r.title, r.gift.text);
    for (const ch of r.chapters) add(ch.text);
  }
  const clean = (s: Set<string>): string[] => [...s].map((x) => x.trim()).filter(Boolean);
  return { missions: clean(missions), achievements: clean(achievements), codex: clean(codex), systems: clean(systems) };
}
