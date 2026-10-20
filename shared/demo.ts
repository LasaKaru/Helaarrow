/**
 * The Steam demo (F50): the same game, built with VITE_DEMO=1 (`npm run
 * build:demo`), limited to the first two lands and the story up to the end
 * of Act II, then an end card that points at the full game.
 */
import { ZoneId } from './terrain';

export const DEMO_ZONES: readonly ZoneId[] = [ZoneId.Meadows, ZoneId.Lanka];
/** The demo story ends when this chapter is finished (the close of Act II). */
export const DEMO_LAST_CHAPTER = 'terraces';

export function demoAllows(zone: number): boolean {
  return (DEMO_ZONES as readonly number[]).includes(zone);
}
