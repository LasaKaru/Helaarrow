export interface EmoteDef {
  id: number;
  key: string;
  name: string;
  icon: string;
  /** Loops until the player moves; otherwise lasts `dur` seconds. */
  loop: boolean;
  dur: number;
}

/** Social emotes (README §14): synced to co-op partners as `emote` events. */
export const EMOTES: readonly EmoteDef[] = [
  { id: 0, key: 'wave', name: 'Wave', icon: '👋', loop: false, dur: 2.6 },
  { id: 1, key: 'ayubowan', name: 'Ayubowan', icon: '🙏', loop: false, dur: 2.8 },
  { id: 2, key: 'cheer', name: 'Cheer', icon: '🙌', loop: false, dur: 3 },
  { id: 3, key: 'dance', name: 'Kandyan dance', icon: '💃', loop: true, dur: 0 },
  { id: 4, key: 'point', name: 'Point', icon: '👉', loop: false, dur: 2.4 },
  { id: 5, key: 'rest', name: 'Rest', icon: '🧘', loop: true, dur: 0 },
];

/** Radial wheel slots: every emote plus the co-op map marker. */
export const WHEEL_SLOTS: readonly { label: string; icon: string; emote: number | null }[] = [
  ...EMOTES.map((e) => ({ label: e.name, icon: e.icon, emote: e.id as number | null })),
  { label: 'Mark spot', icon: '📍', emote: null },
];

export const CHAT_MAX = 200;

/** Collapse whitespace and strip control characters from a chat line. */
export function sanitizeChat(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
}
