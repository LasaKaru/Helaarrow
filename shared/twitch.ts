/**
 * Stream integration (README §18): parsing Twitch IRC lines and running
 * "Chat decides" polls. Pure logic, so it is unit-tested without a socket.
 */

export interface ChatLine {
  user: string;
  channel: string;
  text: string;
}

/** Parse one IRC line. Returns 'PING' payloads, chat messages, or null. */
export function parseIrc(line: string): { ping: string } | ChatLine | null {
  let l = line.replace(/\r?\n$/, '');
  if (l.startsWith('PING')) return { ping: l.slice(5) || ':tmi.twitch.tv' };
  // Strip IRCv3 tags.
  if (l.startsWith('@')) l = l.slice(l.indexOf(' ') + 1);
  const m = /^:([^!\s]+)![^\s]+ PRIVMSG #([^\s]+) :(.*)$/.exec(l);
  if (!m) return null;
  return { user: m[1].toLowerCase().slice(0, 25), channel: m[2].toLowerCase(), text: m[3].slice(0, 500) };
}

/** Channel names: 3–25 letters, digits or underscores. */
export function cleanChannel(s: string): string | null {
  const c = s.trim().replace(/^#/, '').toLowerCase();
  return /^[a-z0-9_]{3,25}$/.test(c) ? c : null;
}

/** "!2", "!vote 2", "2" during a poll → option index 0..n-1, else null. */
export function parseVote(text: string, options: number): number | null {
  const m = /^\s*!?(?:vote\s+)?([1-9])\s*$/i.exec(text);
  if (!m) return null;
  const n = Number(m[1]) - 1;
  return n < options ? n : null;
}

export interface StreamEffect {
  id: string;
  name: string;
  icon: string;
  good: boolean;
}

export const STREAM_EFFECTS: readonly StreamEffect[] = [
  { id: 'pack', name: 'Unleash a Yaksha pack', icon: '👹', good: false },
  { id: 'brute', name: 'Summon a named Brute', icon: '🪨', good: false },
  { id: 'storm', name: 'Call a thunderstorm', icon: '⛈', good: false },
  { id: 'mist', name: 'Roll in the hill mist', icon: '≋', good: false },
  { id: 'heal', name: 'Heal the archer', icon: '❤', good: true },
  { id: 'ink', name: 'Refill ink and ultimate', icon: '💧', good: true },
  { id: 'treasure', name: 'Rain treasure', icon: '💎', good: true },
  { id: 'freeze', name: 'Freeze every Yaksha', icon: '🧊', good: true },
];

/** One poll: a few options, one vote per viewer (they may change it). */
export class StreamPoll {
  readonly votes = new Map<string, number>();

  constructor(readonly options: StreamEffect[], readonly endsAt: number) {}

  vote(user: string, option: number): boolean {
    if (option < 0 || option >= this.options.length) return false;
    this.votes.set(user, option);
    return true;
  }

  counts(): number[] {
    const c = this.options.map(() => 0);
    for (const v of this.votes.values()) c[v]++;
    return c;
  }

  /** Winning option (ties go to the earliest option); null with no votes. */
  winner(): number | null {
    const c = this.counts();
    let best = -1, bi = -1;
    c.forEach((n, i) => {
      if (n > best) {
        best = n;
        bi = i;
      }
    });
    return best > 0 ? bi : null;
  }

  /** Viewers who voted for an option (for naming spawned Yakshas). */
  voters(option: number): string[] {
    return [...this.votes].filter(([, v]) => v === option).map(([u]) => u);
  }
}

/** Pick `n` effects with at least one good and one bad option. */
export function pickEffects(rnd: () => number, n = 3): StreamEffect[] {
  const good = STREAM_EFFECTS.filter((e) => e.good), bad = STREAM_EFFECTS.filter((e) => !e.good);
  const take = (list: readonly StreamEffect[]): StreamEffect => list[Math.floor(rnd() * list.length)];
  const out = [take(good), take(bad)];
  const rest = STREAM_EFFECTS.filter((e) => !out.includes(e));
  while (out.length < n && rest.length) out.push(rest.splice(Math.floor(rnd() * rest.length), 1)[0]);
  // Shuffle so the good option is not always first.
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
