/**
 * Festivals (README §12.4, F11): mission-driven events with their own rules.
 * The eastern festivals keep to their season (shared/seasons.ts); pin a
 * season in Settings to play one out of time.
 */
import { SPRING, SUMMER, AUTUMN, type Season } from './seasons';

export const FESTIVAL_KINDS = ['vesak', 'perahera', 'obon', 'tanabata', 'chuseok', 'yeondeung', 'defend', 'caravan'] as const;
export type FestivalKind = (typeof FESTIVAL_KINDS)[number];

/** Events that run on the festival machinery but are not festivals (no codex entry). */
export const NOT_FESTIVALS: readonly FestivalKind[] = ['defend', 'caravan'];

export function isFestival(type: string): type is FestivalKind {
  return (FESTIVAL_KINDS as readonly string[]).includes(type);
}

/** The season an eastern festival belongs to (none = any time). */
export const FESTIVAL_SEASON: Partial<Record<FestivalKind, Season>> = { obon: SUMMER, tanabata: SUMMER, chuseok: AUTUMN, yeondeung: SPRING };

/** What the giver says when the festival fails. */
export const FESTIVAL_FAIL: Record<FestivalKind, string> = {
  vesak: 'The lanterns stayed dark. Talk to the giver to try again.',
  perahera: 'The tusker fell back. Talk to the Nilame to try again.',
  obon: 'The yagura fell silent and the dance broke up. Talk to the giver to try again.',
  tanabata: 'The stars drifted apart before the bridge was made. Talk to the giver to try again.',
  chuseok: 'The moon rose on an empty table. Talk to the giver to try again.',
  yeondeung: 'The elephant lantern went dark. Talk to the giver to try again.',
  defend: 'The hearth went cold and the village fled. Talk to the headman to try again.',
  caravan: 'The bandits took the whole caravan. Talk to the merchant to try again.',
};
