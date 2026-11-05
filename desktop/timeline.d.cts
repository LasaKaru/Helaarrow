export interface TimelineParsed { kind: 'mode' | 'state' | 'event'; mode?: number; text?: string; icon?: string; title?: string; priority?: number; offset?: number; duration?: number; clip?: number }
export function parseRequest(req: unknown): TimelineParsed | null;
export function timeline(req: unknown, opts?: { steamActive?: boolean; load?: () => unknown }): boolean;
export const MODES: Record<'playing' | 'staging' | 'menus' | 'loading', number>;
export const CLIP: Record<'none' | 'standard' | 'featured', number>;
