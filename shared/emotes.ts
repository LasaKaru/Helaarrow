export interface EmoteDef {
  id: number;
  key: string;
  name: string;
  icon: string;
  /** Loops until the player moves; otherwise lasts `dur` seconds. */
  loop: boolean;
  dur: number;
  /** Townsfolk-only poses stay off the player's emote wheel. */
  npc?: boolean;
}

/** Social emotes (README §14): synced to co-op partners as `emote` events. */
export const EMOTES: readonly EmoteDef[] = [
  { id: 0, key: 'wave', name: 'Wave', icon: '👋', loop: false, dur: 2.6 },
  { id: 1, key: 'ayubowan', name: 'Ayubowan', icon: '🙏', loop: false, dur: 2.8 },
  { id: 2, key: 'cheer', name: 'Cheer', icon: '🙌', loop: false, dur: 3 },
  { id: 3, key: 'dance', name: 'Kandyan dance', icon: '💃', loop: true, dur: 0 },
  { id: 4, key: 'point', name: 'Point', icon: '👉', loop: false, dur: 2.4 },
  { id: 5, key: 'rest', name: 'Rest', icon: '🧘', loop: true, dur: 0 },
  { id: 6, key: 'sit', name: 'Sit', icon: '🪑', loop: true, dur: 0 },
  { id: 7, key: 'talk', name: 'Chat', icon: '💬', loop: true, dur: 0 },
  { id: 8, key: 'cower', name: 'Cower', icon: '😨', loop: true, dur: 0, npc: true },
  { id: 9, key: 'lookout', name: 'Look out', icon: '🔭', loop: true, dur: 0 },
  { id: 10, key: 'lean', name: 'Arms crossed', icon: '🙅', loop: true, dur: 0 },
];

/** Pose ids used by the townsfolk AI. */
export const POSE = { wave: 0, ayubowan: 1, cheer: 2, point: 4, sit: 6, talk: 7, cower: 8, lookout: 9, lean: 10 } as const;

/** Radial wheel slots: every emote plus the co-op map marker. */
export const WHEEL_SLOTS: readonly { label: string; icon: string; emote: number | null }[] = [
  ...EMOTES.filter((e) => !e.npc).map((e) => ({ label: e.name, icon: e.icon, emote: e.id as number | null })),
  { label: 'Mark spot', icon: '📍', emote: null },
];

export const CHAT_MAX = 200;

/** Collapse whitespace and strip control characters from a chat line. */
export function sanitizeChat(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
}
