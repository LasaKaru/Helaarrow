import * as THREE from 'three';
import { toon } from '../render/Materials';
import { HeroModel } from '../characters/HeroModel';
import { civilianLook } from '../../shared/civilians';
import { faceScore } from '../../shared/archery';
import {
  CHAMPION, CONTEST, FINAL, NEW_CIRCUIT, STOPS, buttsPoints, canEnter, parseCircuit, popinjayPoints, railPos, stopIn, type CircuitState, type Stop,
} from '../../shared/tournament';
import type { CityStyle } from '../../shared/terrain';
import type { ZoneId } from '../../shared/zones';
import { Arrows } from '../combat/Arrows';
import { t } from '../i18n';

const KEY = 'helarrow.circuit.v1';

export interface TournamentHost {
  playerPos(): THREE.Vector3;
  /** On foot and not a crow. */
  canAct(): boolean;
  isCrow(): boolean;
  groundAt(x: number, z: number): number;
  /** This land's contest field (the shooting line, facing the targets), if it has a stop. */
  field(): { x: number; z: number; yaw: number } | null;
  style(): CityStyle;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  dialog(html: string | null): void;
  pay(shards: number): void;
  xp(n: number): void;
  give(item: string): void;
  sound(kind: 'hit' | 'miss' | 'win'): void;
  confetti(at: THREE.Vector3): void;
}

/** Something on the field an arrow can strike. */
interface Mark {
  kind: 'board' | 'runner' | 'piece';
  index: number;
  root: THREE.Object3D;
  /** Face: half-size and facing; piece: radius. */
  w: number;
  hh: number;
}

interface Round {
  stop: Stop;
  t: number;
  score: number;
  shots: number;
  /** Running target: seconds on the rail and its pace. */
  railT: number;
  speed: number;
  /** Popinjay pieces knocked off. */
  down: number;
}

/**
 * The tournament circuit (Phase 10, X10): in each host land a field outside
 * the city walls, a judge's table and the stop's famous rival. Talk to the
 * judge to hear the rules and the score to beat, then shoot from the line:
 * butts (six arrows at three boards), a running target on a rail, or the
 * popinjay on its pole. Results are saved on this device.
 */
export class Tournament {
  readonly group = new THREE.Group();
  private data: CircuitState = parseCircuit(null);
  private stop: Stop | null = null;
  private at: { x: number; z: number; yaw: number } | null = null;
  private marks: Mark[] = [];
  private runner: THREE.Group | null = null;
  private rival: HeroModel | null = null;
  private round: Round | null = null;
  private talking = false;

  constructor(private readonly host: TournamentHost) {
    try {
      this.data = parseCircuit(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.data = { ...NEW_CIRCUIT, won: [], best: {} };
    }
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window */ }
  }

  get state(): Readonly<CircuitState> {
    return this.data;
  }

  get active(): boolean {
    return this.round !== null;
  }

  /** The judge's table: beside the shooting line. */
  get judge(): { x: number; z: number } | null {
    const f = this.at;
    if (!f) return null;
    return { x: f.x + Math.cos(f.yaw) * -6, z: f.z - Math.sin(f.yaw) * -6 };
  }

  /** A point `d` metres out along the field and `side` metres across it. */
  private spot(d: number, side: number): { x: number; z: number } {
    const f = this.at!;
    return { x: f.x + Math.sin(f.yaw) * d + Math.cos(f.yaw) * side, z: f.z + Math.cos(f.yaw) * d - Math.sin(f.yaw) * side };
  }

  load(zone: ZoneId): void {
    this.end();
    this.clear();
    this.stop = stopIn(zone);
    this.at = this.stop ? this.host.field() : null;
    if (!this.stop || !this.at) return;
    this.build(this.stop);
    Arrows.marks = (p0, p1) => this.hitTest(p0, p1);
    Arrows.onMark = (hit) => { if (hit.local) this.onMark(hit.pos, hit.root); };
  }

  private clear(): void {
    if (Arrows.marks) Arrows.marks = null;
    this.rival?.removeFrom(this.group);
    this.rival?.dispose();
    this.rival = null;
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.group.clear();
    this.marks = [];
    this.runner = null;
    this.talking = false;
  }

  // --- The field -----------------------------------------------------------------------------
  private build(stop: Stop): void {
    const f = this.at!;
    const g = this.group;
    const wood = toon(0x6a4a2e), cloth = toon(0xb5121b), white = toon(0xf4f0e6), gold = toon(0xd8a830);
    const put = (o: THREE.Object3D, d: number, side: number, y = 0): THREE.Object3D => {
      const p = this.spot(d, side);
      o.position.set(p.x, this.host.groundAt(p.x, p.z) + y, p.z);
      o.rotation.y = f.yaw;
      g.add(o);
      return o;
    };
    // The shooting line, chalked across the grass, and pennants either end.
    const line = new THREE.Mesh(new THREE.PlaneGeometry(12, 0.25), white);
    line.rotation.x = -Math.PI / 2;
    const lineG = new THREE.Group();
    lineG.add(line);
    line.position.y = 0.05;
    put(lineG, 0, 0);
    for (const side of [-6.5, 6.5]) {
      const pole = new THREE.Group();
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3, 6), wood);
      staff.position.y = 1.5;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), toon(side < 0 ? 0xb5121b : 0xd8a830, { side: THREE.DoubleSide }));
      flag.position.set(0.45, 2.6, 0);
      flag.rotation.y = Math.PI / 2;
      pole.add(staff, flag);
      put(pole, 0, side);
    }
    // The judge's table under a striped awning.
    const table = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.8), wood);
    top.position.y = 0.85;
    table.add(top);
    for (const [x, z] of [[-0.8, -0.35], [0.8, -0.35], [0.8, 0.35], [-0.8, 0.35]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), wood);
      leg.position.set(x, 0.42, z);
      table.add(leg);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 1.6), cloth);
    awning.position.y = 2.4;
    table.add(awning);
    for (const [x, z] of [[-1.2, -0.7], [1.2, -0.7], [1.2, 0.7], [-1.2, 0.7]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 5), wood);
      post.position.set(x, 1.2, z);
      table.add(post);
    }
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.07, 0.28, 10), gold);
    cup.position.set(0.5, 1.03, 0);
    table.add(cup);
    put(table, -2, -6);
    // The rival, waiting by the table with a bow.
    const look = civilianLook(this.host.style(), 77000 + STOPS.indexOf(stop) * 31).look;
    this.rival = new HeroModel({ ...look, bow: '#b5121b' });
    this.rival.freeze();
    this.rival.setWeapon('bow');
    this.rival.addTo(g);
    const rp = this.spot(-1, -8);
    this.rival.root.position.set(rp.x, this.host.groundAt(rp.x, rp.z), rp.z);
    this.rival.root.rotation.y = f.yaw;
    // The targets.
    if (stop.kind === 'butts') {
      CONTEST.butts.boards.forEach((d, i) => {
        const b = this.board(CONTEST.butts.w, 1.5);
        put(b.stand, d, (i - 1) * 6);
        this.marks.push({ kind: 'board', index: i, root: b.face, w: CONTEST.butts.w, hh: CONTEST.butts.w });
      });
    } else if (stop.kind === 'running') {
      const R = CONTEST.running;
      const rail = new THREE.Group();
      const beam = new THREE.Mesh(new THREE.BoxGeometry(R.rail + 2, 0.12, 0.2), wood);
      beam.position.y = 0.5;
      rail.add(beam);
      for (const x of [-(R.rail / 2 + 1), R.rail / 2 + 1]) {
        const end = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.2, 0.3), wood);
        end.position.set(x, 0.6, 0);
        rail.add(end);
      }
      // A screen of hay bales behind it.
      for (let k = -4; k <= 4; k++) {
        const bale = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 1), toon(0xd8c070));
        bale.position.set(k * 2.7, 0.7, -2.5);
        rail.add(bale);
      }
      put(rail, R.dist, 0);
      const b = this.board(R.w, 1.1);
      this.runner = b.stand;
      put(b.stand, R.dist, 0);
      this.marks.push({ kind: 'runner', index: 0, root: b.face, w: R.w, hh: R.w });
    } else {
      const P = CONTEST.popinjay;
      const pole = new THREE.Group();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, P.pole, 8), wood);
      mast.position.y = P.pole / 2;
      pole.add(mast);
      put(pole, P.dist, 0);
      this.bird(P.pole);
    }
  }

  /** A round target face on a stand; the face is what arrows strike. */
  private board(w: number, h: number): { stand: THREE.Group; face: THREE.Group } {
    const stand = new THREE.Group();
    const wood = toon(0x6a4a2e);
    for (const x of [-w * 0.8, w * 0.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, h + w, 0.08), wood);
      leg.position.set(x, (h + w) / 2, 0.15);
      leg.rotation.x = -0.12;
      stand.add(leg);
    }
    const face = new THREE.Group();
    face.position.y = h;
    const rings = [[1, 0xf4f0e6], [0.8, 0x1a1a1a], [0.6, 0x1e5ad6], [0.4, 0xc0302a], [0.2, 0xf2c22e]] as const;
    rings.forEach(([r, c], i) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(w * r, 20), toon(c, { side: THREE.DoubleSide }));
      // Face the shooting line (the field's yaw points away from it).
      m.rotation.y = Math.PI;
      m.position.z = -0.02 - i * 0.004;
      face.add(m);
    });
    const back = new THREE.Mesh(new THREE.CylinderGeometry(w * 1.02, w * 1.02, 0.12, 20), toon(0xd8c070));
    back.rotation.x = Math.PI / 2;
    back.position.z = 0.05;
    face.add(back);
    stand.add(face);
    return { stand, face };
  }

  /** The popinjay: a wooden bird of five pieces on top of the pole (wings, tail, head, then the body). */
  private bird(h: number): void {
    const P = CONTEST.popinjay;
    const colours = [0x2f8a4a, 0x2f8a4a, 0xe0102f, 0xf2c22e, 0x1e5ad6];
    const offs: [number, number, number][] = [[-0.45, 0.1, 0], [0.45, 0.1, 0], [0, 0, 0.5], [0, 0.35, -0.3], [0, 0, 0]];
    for (let k = 0; k < P.pieces; k++) {
      const piece = new THREE.Group();
      const m = new THREE.Mesh(k === P.pieces - 1 ? new THREE.SphereGeometry(0.32, 10, 8) : new THREE.BoxGeometry(k < 2 ? 0.55 : 0.2, 0.12, k < 2 ? 0.3 : 0.4), toon(colours[k]));
      piece.add(m);
      const p = this.spot(P.dist + offs[k][2], offs[k][0]);
      piece.position.set(p.x, this.host.groundAt(this.spot(P.dist, 0).x, this.spot(P.dist, 0).z) + h + 0.35 + offs[k][1], p.z);
      piece.rotation.y = this.at!.yaw;
      this.group.add(piece);
      this.marks.push({ kind: 'piece', index: k, root: piece, w: k === P.pieces - 1 ? 0.4 : 0.38, hh: 0 });
    }
  }

  // --- Hits ----------------------------------------------------------------------------------
  /** The first mark a segment strikes. */
  private hitTest(p0: THREE.Vector3, p1: THREE.Vector3): { t: number; root: THREE.Object3D } | null {
    if (!this.round) return null;
    let best: { t: number; root: THREE.Object3D } | null = null;
    const d = new THREE.Vector3().subVectors(p1, p0);
    const c = new THREE.Vector3();
    const body = CONTEST.popinjay.pieces - 1;
    for (const m of this.marks) {
      if (!m.root.visible) continue;
      // The popinjay's body is fixed fast to the pole: arrows pass by it until the wings, tail and head are off.
      if (m.kind === 'piece' && m.index === body && this.round.down < body) continue;
      m.root.getWorldPosition(c);
      let tt = -1;
      if (m.kind === 'piece') {
        // Segment against a sphere.
        const f = new THREE.Vector3().subVectors(p0, c);
        const a = d.dot(d), b = 2 * f.dot(d), cc = f.dot(f) - m.w * m.w;
        const disc = b * b - 4 * a * cc;
        if (disc < 0 || a < 1e-9) continue;
        tt = (-b - Math.sqrt(disc)) / (2 * a);
      } else {
        // Segment against the face plane, then inside the face.
        const yaw = this.at!.yaw;
        const n = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        const den = d.dot(n);
        if (Math.abs(den) < 1e-6) continue;
        tt = c.clone().sub(p0).dot(n) / den;
        if (tt < 0 || tt > 1) continue;
        const p = p0.clone().addScaledVector(d, tt);
        const ux = Math.cos(yaw), uz = -Math.sin(yaw);
        const dx = (p.x - c.x) * ux + (p.z - c.z) * uz, dy = p.y - c.y;
        if (Math.hypot(dx / m.w, dy / m.hh) > 1.05) continue;
      }
      if (tt >= 0 && tt <= 1 && (!best || tt < best.t)) best = { t: tt, root: m.root };
    }
    return best;
  }

  private onMark(pos: THREE.Vector3, root: THREE.Object3D): void {
    const r = this.round;
    const m = this.marks.find((x) => x.root === root);
    if (!r || !m) return;
    const c = new THREE.Vector3();
    root.getWorldPosition(c);
    const yaw = this.at!.yaw;
    const face = (): number => faceScore({ x: c.x, z: c.z, h: 0, yaw, w: m.w, hh: m.hh }, (pos.x - c.x) * Math.cos(yaw) - (pos.z - c.z) * Math.sin(yaw), pos.y - c.y);
    if (m.kind === 'board') {
      r.shots++;
      const pts = buttsPoints(m.index, face());
      r.score += pts;
      this.host.toast(`🎯 +${pts}${m.index ? ` (×${CONTEST.butts.mul[m.index]})` : ''}`);
      this.host.sound('hit');
      if (r.shots >= CONTEST.butts.arrows) this.finish();
      return;
    }
    if (m.kind === 'runner') {
      const pts = face();
      r.score += pts;
      r.speed += CONTEST.running.faster;
      this.host.toast(`🎯 +${pts}`);
      this.host.sound('hit');
      return;
    }
    // The popinjay: the body only comes down once the rest is off.
    const P = CONTEST.popinjay;
    root.visible = false;
    const pts = popinjayPoints(m.index === P.pieces - 1 ? P.pieces - 1 : 0, r.t);
    r.down++;
    r.score += pts;
    this.host.confetti(c);
    this.host.toast(`🐦 +${pts}`);
    this.host.sound('hit');
    if (r.down >= P.pieces) this.finish();
  }

  /** A local arrow struck something else (a miss uses up one of the butts arrows). */
  onImpact(): void {
    const r = this.round;
    if (!r || r.stop.kind !== 'butts') return;
    r.shots++;
    this.host.sound('miss');
    if (r.shots >= CONTEST.butts.arrows) this.finish();
  }

  // --- Talking to the judge and running a round ----------------------------------------------
  interact(pressed: boolean, key: string): string | null {
    const stop = this.stop, j = this.judge;
    if (!stop || !j || this.round) return null;
    const p = this.host.playerPos();
    const near = Math.hypot(p.x - j.x, p.z - j.z) < CONTEST.judge && this.host.canAct();
    if (!near) {
      if (this.talking) {
        this.talking = false;
        this.host.dialog(null);
      }
      return null;
    }
    const best = this.data.best[stop.id] ?? 0;
    const won = this.data.won.includes(stop.id);
    if (!canEnter(stop, this.data.won)) {
      const n = STOPS.filter((s) => s.id !== FINAL && this.data.won.includes(s.id)).length;
      return `🏹 ${t(stop.title)} · ${t('The final opens once you have won every other stop on the circuit')} (${n}/${STOPS.length - 1})`;
    }
    if (this.talking) {
      if (pressed) {
        this.talking = false;
        this.host.dialog(null);
        this.start(stop);
        return null;
      }
      return `<b>[${key}]</b> ${t('Step up to the line')}`;
    }
    if (pressed) {
      this.talking = true;
      const rules = { butts: 'Six arrows at three boards. The middle board scores double, the far board triple.', running: 'A painted board slides along the rail. Hit it as it runs; it comes back faster every time.', popinjay: 'A wooden bird on a tall pole. Each hit knocks off a piece; bring down the body for the big score and the seconds left as a bonus.' }[stop.kind];
      this.host.dialog(`<div class="dlg-name">${stop.rival.name}<span>${t(stop.rival.title)}</span></div><p>“${t(stop.rival.line)}”</p><p>${t(rules)}</p><div class="dlg-reward">${t('Score to beat')}: ${stop.par} · ${t('Your best')}: ${best}${won ? ' ✓' : ` · +${stop.prize} ◆`}</div>`);
      return null;
    }
    const kind = { butts: 'Butts', running: 'Running target', popinjay: 'Popinjay' }[stop.kind];
    return `<b>[${key}]</b> 🏹 ${t(stop.title)} (${stop.city}) · ${t(kind)} · ${t('Rival')}: ${stop.rival.name} ${stop.par} · ${t('Your best')} ${best}${won ? ' ✓' : ''}`;
  }

  private start(stop: Stop): void {
    const time = stop.kind === 'butts' ? CONTEST.butts.time : stop.kind === 'running' ? CONTEST.running.time : CONTEST.popinjay.time;
    this.round = { stop, t: time, score: 0, shots: 0, railT: 0, speed: CONTEST.running.speed, down: 0 };
    for (const m of this.marks) m.root.visible = true;
    this.host.banner(t(stop.title).toUpperCase(), stop.kind === 'butts' ? `${CONTEST.butts.arrows} ${t('arrows')} · ${t('Score to beat')} ${stop.par}` : `${time} ${t('seconds')} · ${t('Score to beat')} ${stop.par}`);
  }

  update(dt: number): void {
    const r = this.round;
    if (this.runner && this.at) {
      // The running target slides along its rail (and idles slowly between rounds).
      if (r) r.railT += dt;
      const x = railPos(r ? r.railT : performance.now() / 1000 * 0.25, r ? r.speed : CONTEST.running.speed) * (CONTEST.running.rail / 2);
      const p = this.spot(CONTEST.running.dist, x);
      this.runner.position.set(p.x, this.host.groundAt(p.x, p.z), p.z);
    }
    if (!r) return;
    r.t -= dt;
    const p = this.host.playerPos();
    if (this.host.isCrow() || Math.hypot(p.x - this.at!.x, p.z - this.at!.z) > CONTEST.line + 6) {
      this.host.toast(t('You left the line — the round is void'));
      this.host.sound('miss');
      this.end();
      return;
    }
    if (r.t <= 0) this.finish();
  }

  private finish(): void {
    const r = this.round!;
    const stop = r.stop;
    const score = Math.round(r.score);
    this.data.best[stop.id] = Math.max(this.data.best[stop.id] ?? 0, score);
    if (score > stop.par) {
      const first = !this.data.won.includes(stop.id);
      if (first) {
        this.data.won.push(stop.id);
        this.host.pay(stop.prize);
        this.host.xp(300);
      }
      this.host.sound('win');
      this.host.confetti(this.host.playerPos().clone().setY(this.host.playerPos().y + 3));
      if (stop.id === FINAL && !this.data.champion) {
        this.data.champion = true;
        this.host.pay(CHAMPION.shards);
        this.host.xp(CHAMPION.xp);
        this.host.give(CHAMPION.item);
        this.host.banner(t('Champion of the Circuit'), `${t('You beat')} ${stop.rival.name} · ${score} – ${stop.par} · +${CHAMPION.shards + stop.prize} ◆`);
      } else this.host.banner(t('Stop won!'), `${t('You beat')} ${stop.rival.name} · ${score} – ${stop.par}${first ? ` · +${stop.prize} ◆` : ''}`);
    } else {
      this.host.banner(`${score} – ${stop.par}`, t('The rival keeps the prize — try again'));
      this.host.sound('miss');
    }
    this.save();
    this.end();
  }

  /** Stop any round (the targets reset). */
  end(): void {
    this.round = null;
    for (const m of this.marks) m.root.visible = true;
  }

  objective(): string | null {
    const r = this.round;
    if (!r) return null;
    const tl = `${Math.ceil(Math.max(0, r.t))}s`;
    const extra = r.stop.kind === 'butts' ? ` · ${t('arrows')} ${Math.min(r.shots + 1, CONTEST.butts.arrows)}/${CONTEST.butts.arrows}` : r.stop.kind === 'popinjay' ? ` · 🐦 ${r.down}/${CONTEST.popinjay.pieces}` : '';
    return `🏹 ${t(r.stop.title)} · ${r.score} / ${r.stop.par}${extra} · ${tl}`;
  }
}
