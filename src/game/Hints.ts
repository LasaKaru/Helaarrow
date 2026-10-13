import { HINTS, hintText, parseSeen, type HintId } from '../../shared/hints';

const KEY = 'helarrow.hints.v1';

export interface HintHost {
  enabled(): boolean;
  key(action: string): string;
  show(title: string, html: string): void;
}

/**
 * The stealth field guide (README §8.6): each hint shows once, queued so
 * two never overlap, and remembered across sessions.
 */
export class Hints {
  private seen: Set<HintId>;
  private readonly queue: HintId[] = [];
  private gap = 0;

  constructor(private readonly host: HintHost) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      raw = null;
    }
    this.seen = parseSeen(raw);
  }

  has(id: HintId): boolean {
    return this.seen.has(id);
  }

  trigger(id: HintId): void {
    if (this.seen.has(id) || this.queue.includes(id) || !this.host.enabled()) return;
    this.queue.push(id);
  }

  update(dt: number): void {
    this.gap -= dt;
    if (this.gap > 0 || !this.queue.length) return;
    const id = this.queue.shift()!;
    this.seen.add(id);
    try {
      localStorage.setItem(KEY, JSON.stringify([...this.seen]));
    } catch {
      /* ignore */
    }
    const def = HINTS[id];
    this.host.show(def.title, hintText(def, (a) => this.host.key(a)));
    this.gap = 9;
  }

  /** Forget every hint (Settings › Interface). */
  reset(): void {
    this.seen.clear();
    this.queue.length = 0;
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }
}
