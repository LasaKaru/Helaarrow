export function parseKeyboard(req: unknown): { hide: true } | { mode: number; x: number; y: number; w: number; h: number } | null;
export function keyboard(req: unknown, opts?: { steamActive?: boolean; load?: () => unknown }): boolean;
export function keyboardWanted(opts?: { steamActive?: boolean; load?: () => unknown }): boolean;
export const MODES: Record<'single' | 'multi' | 'email' | 'numeric', number>;
