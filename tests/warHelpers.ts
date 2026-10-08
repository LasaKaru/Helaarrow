export * from '../shared/war';
import type { WarState } from '../shared/war';
export const isWarOver = (w: WarState): boolean => w.winner >= 0;
