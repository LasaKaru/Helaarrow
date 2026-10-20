/**
 * Every string of the game's content that is translated as a whole (F46):
 * mission text, NPC roles, achievements and the lore codex. The language
 * packs in src/i18n/content/ map each of these English strings to its
 * translation; tests/content-i18n.test.ts checks they are complete.
 */
import { MISSIONS } from './missions';
import { ACHIEVEMENTS } from './achievements';
import { CODEX, CODEX_CATEGORIES } from './codex';

/** Labels the content screens add around that text. */
export const CONTENT_LABELS = ['Achievements', 'Codex', 'Achievement unlocked', 'Secret achievement', 'Keep playing to reveal it.', 'You can do it!'] as const;

export function contentStrings(): { missions: string[]; achievements: string[]; codex: string[] } {
  const missions = new Set<string>(), achievements = new Set<string>(), codex = new Set<string>();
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
  const clean = (s: Set<string>): string[] => [...s].map((x) => x.trim()).filter(Boolean);
  return { missions: clean(missions), achievements: clean(achievements), codex: clean(codex) };
}
