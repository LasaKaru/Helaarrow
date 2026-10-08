import { h } from './dom';
import { SIGILS, recognize, type Pt, type SigilDef } from '../../shared/sigils';

/**
 * Brush Sigil canvas: while the sigil key is held the player paints a
 * stroke with the mouse (or right stick); the ink trail is drawn with a
 * brush look, and a strip of hints shows the six shapes.
 */
export class SigilOverlay {
  private readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly result: HTMLDivElement;
  private stroke: Pt[] = [];
  private cursor: Pt = [0, 0];
  active = false;

  constructor(parent: HTMLElement) {
    this.canvas = h('canvas', { class: 'sigil-canvas' });
    this.ctx = this.canvas.getContext('2d')!;
    this.result = h('div', { class: 'sigil-result' });
    const hints = h('div', { class: 'sigil-hints' }, ...SIGILS.map((s) => {
      const c = h('canvas', { width: 44, height: 44 });
      this.drawTemplate(c.getContext('2d')!, s);
      return h('div', { class: 'sigil-hint' }, c, h('span', { text: s.name }));
    }));
    this.root = h('div', { class: 'sigil hidden' }, this.canvas, hints);
    parent.append(this.root, this.result);
  }

  private drawTemplate(ctx: CanvasRenderingContext2D, s: SigilDef): void {
    const xs = s.stroke.map((p) => p[0]), ys = s.stroke.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const span = Math.max(maxX - minX, maxY - minY) || 1;
    const k = 30 / span;
    const ox = 22 - ((minX + maxX) / 2) * k, oy = 22 - ((minY + maxY) / 2) * k;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    s.stroke.forEach(([x, y], i) => (i ? ctx.lineTo(x * k + ox, y * k + oy) : ctx.moveTo(x * k + ox, y * k + oy)));
    ctx.stroke();
  }

  begin(): void {
    this.active = true;
    this.stroke = [];
    this.cursor = [0, 0];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.canvas.clientWidth * dpr) || 600;
    this.canvas.height = Math.round(this.canvas.clientHeight * dpr) || 600;
    this.root.classList.remove('hidden');
    this.redraw();
  }

  /** Move the brush by a screen-space delta (pixels). */
  move(dx: number, dy: number): void {
    if (!this.active || (dx === 0 && dy === 0)) return;
    const lim = 260;
    this.cursor = [Math.max(-lim, Math.min(lim, this.cursor[0] + dx)), Math.max(-lim, Math.min(lim, this.cursor[1] + dy))];
    this.stroke.push([this.cursor[0], this.cursor[1]]);
    this.redraw();
  }

  /** Finish the stroke and return the recognised sigil (or null). */
  end(): SigilDef | null {
    this.active = false;
    this.root.classList.add('hidden');
    const r = recognize(this.stroke);
    this.flash(r ? `${r.def.glyph}  ${r.def.name}` : 'The sigil fizzles', !!r);
    return r?.def ?? null;
  }

  private flash(text: string, ok: boolean): void {
    this.result.textContent = text;
    this.result.className = `sigil-result show${ok ? '' : ' bad'}`;
    window.setTimeout(() => { this.result.className = 'sigil-result'; }, 1100);
  }

  private redraw(): void {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const k = W / 600;
    ctx.clearRect(0, 0, W, H);
    // Brush: a thick dark stroke with a lighter core suggests wet ink.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [width, style] of [[16 * k, 'rgba(17,17,17,0.9)'], [6 * k, 'rgba(70,70,80,0.65)']] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      this.stroke.forEach(([x, y], i) => (i ? ctx.lineTo(W / 2 + x * k, H / 2 + y * k) : ctx.moveTo(W / 2 + x * k, H / 2 + y * k)));
      ctx.stroke();
    }
    // Brush tip.
    ctx.fillStyle = '#e0102f';
    ctx.beginPath();
    ctx.arc(W / 2 + this.cursor[0] * k, H / 2 + this.cursor[1] * k, 7 * k, 0, Math.PI * 2);
    ctx.fill();
  }
}
