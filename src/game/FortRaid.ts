import * as THREE from 'three';
import { toon } from '../render/Materials';
import { RAIDPLAN, allVoted, planPay, tally, type Plan } from '../../shared/raidplan';
import type { GameEvent } from '../../shared/protocol';
import { t } from '../i18n';

type PlanEvent = Extract<GameEvent, { k: 'fortplan' }>;

export interface FortRaidHost {
  /** This game decides (single player or the co-op host). */
  authority(): boolean;
  localId(): string;
  /** Everyone in the party, you included. */
  players(): number;
  playerPositions(): THREE.Vector3[];
  playerPos(): THREE.Vector3;
  canAct(): boolean;
  groundAt(x: number, z: number): number;
  /** The fort's war horn (null once the fort is taken or where there is none). */
  rally(): { x: number; z: number; yaw: number } | null;
  fortTaken(): boolean;
  bellRang(): boolean;
  blowGate(): void;
  cutRoad(): void;
  setWatch(mul: number): void;
  send(e: GameEvent): void;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  sound(kind: 'horn' | 'click' | 'boom' | 'won'): void;
  /** The raid bonus on top of the fort's own reward: this many times the fort's XP and shards. */
  bonus(times: number): void;
}

/**
 * Co-op fort raids (Phase 10, X10): the planning table beside a fort's war
 * horn. Each player votes loud or silent; once everyone has voted the table
 * counts down and the host starts the raid with the majority's plan, then
 * pays the plan's bonus when the fort falls. Works alone too (a party of one).
 */
export class FortRaid {
  readonly group = new THREE.Group();
  private votes = new Map<string, Plan>();
  private counts: [number, number] = [0, 0];
  private mine: Plan | null = null;
  private countdown = -1;
  private plan: Plan | null = null;
  private blown = false;
  private t = 0;
  private table: { x: number; z: number } | null = null;

  constructor(private readonly host: FortRaidHost) {}

  /** The plan under way, if a raid has begun. */
  get active(): Plan | null {
    return this.plan;
  }

  /** Your damage while a loud raid is on. */
  damageMul(): number {
    return this.plan === 'loud' ? RAIDPLAN.loud.damage : 1;
  }

  /** Votes so far (tests): [loud, silent]. */
  get tallies(): [number, number] {
    return this.counts;
  }

  /** Set up the table beside this land's war horn (call after the fort loads). */
  load(): void {
    this.reset(false);
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.group.clear();
    const r = this.host.rally();
    this.table = null;
    if (!r) return;
    // Beside the horn, to its left as you face the fort.
    const x = r.x + Math.cos(r.yaw) * RAIDPLAN.side, z = r.z - Math.sin(r.yaw) * RAIDPLAN.side;
    this.table = { x, z };
    const g = new THREE.Group();
    const wood = toon(0x6a4a2e);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.1), wood);
    top.position.y = 0.9;
    const map = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), toon(0xe8dcc0));
    map.rotation.x = -Math.PI / 2;
    map.position.y = 0.95;
    // The fort drawn on the map in red ink, and two markers for the plans.
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.22, 16), toon(0xb5121b, { side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.96, -0.1);
    const black = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), toon(0x1a1a1a));
    black.position.set(-0.4, 0.99, 0.25);
    const red = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), toon(0xe0102f));
    red.position.set(0.4, 0.99, 0.25);
    g.add(top, map, ring, black, red);
    for (const [lx, lz] of [[-0.7, -0.45], [0.7, -0.45], [0.7, 0.45], [-0.7, 0.45]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), wood);
      leg.position.set(lx, 0.45, lz);
      g.add(leg);
    }
    g.position.set(x, this.host.groundAt(x, z), z);
    g.rotation.y = r.yaw;
    this.group.add(g);
  }

  private reset(keepTable = true): void {
    this.votes.clear();
    this.counts = [0, 0];
    this.mine = null;
    this.countdown = -1;
    this.plan = null;
    this.blown = false;
    this.t = 0;
    this.host.setWatch(1);
    if (!keepTable) this.table = null;
  }

  interact(pressed: boolean, key: string): string | null {
    const tb = this.table;
    if (!tb || !this.host.canAct() || this.host.fortTaken()) return null;
    const p = this.host.playerPos();
    if (Math.hypot(p.x - tb.x, p.z - tb.z) > RAIDPLAN.reach) return null;
    const name = (v: Plan): string => t(v === 'loud' ? 'Loud' : 'Silent');
    if (this.plan) return `🗺 ${t('Plan the raid')}: ${name(this.plan)}`;
    if (pressed) {
      this.mine = this.mine === 'silent' ? 'loud' : 'silent';
      this.host.sound('click');
      this.host.toast(t(this.mine === 'silent' ? 'Silent plan: in at the change of the watch — take the fort before the bell rings for double the reward' : 'Loud plan: the gate is blown, the road behind is cut — take the fort fast for half again'));
      if (this.host.authority()) this.vote(this.host.localId(), this.mine);
      else this.host.send({ k: 'fortplan', s: 'vote', v: this.mine });
      return null;
    }
    const [loud, silent] = this.counts;
    const waiting = Math.max(0, Math.min(this.host.players(), RAIDPLAN.max) - loud - silent);
    const next = this.mine === 'silent' ? 'loud' : 'silent';
    const status = `${t('Silent')} ${silent} · ${t('Loud')} ${loud}${waiting ? ` · ${t('waiting for')} ${waiting}` : this.countdown >= 0 ? ` · ${t('The raid begins in')} ${Math.ceil(this.countdown)}` : ''}`;
    return `<b>[${key}]</b> 🗺 ${t('Vote')}: ${name(next)} · ${status}`;
  }

  /** The host counts a vote. */
  private vote(id: string, v: Plan): void {
    if (this.plan) return;
    this.votes.set(id, v);
    const c = tally([...this.votes.values()]);
    this.counts = [c.loud, c.silent];
    this.host.send({ k: 'fortplan', s: 'tally', c: this.counts });
    // Everyone has voted: count down (a changed vote starts the count again).
    this.countdown = allVoted(this.votes.size, this.host.players()) ? RAIDPLAN.countdown : -1;
  }

  remote(id: string, e: PlanEvent): void {
    if (e.s === 'vote') {
      if (this.host.authority() && e.v) this.vote(id, e.v);
      return;
    }
    if (this.host.authority()) return;
    if (e.s === 'tally' && e.c) this.counts = e.c;
    else if (e.s === 'go' && e.v) this.begin(e.v);
    else if (e.s === 'blown') this.blow();
    else if (e.s === 'end') this.finish(e.m ?? 0);
  }

  update(dt: number): void {
    if (!this.table) return;
    if (this.plan) this.t += dt;
    if (!this.host.authority()) return;
    if (!this.plan) {
      if (this.countdown < 0) return;
      this.countdown -= dt;
      if (this.countdown <= 0) {
        const plan = tally([...this.votes.values()]).plan;
        this.host.send({ k: 'fortplan', s: 'go', v: plan });
        this.begin(plan);
      }
      return;
    }
    // The raid under way.
    if (this.host.fortTaken()) {
      const m = planPay(this.plan, this.blown || this.host.bellRang(), this.t);
      this.host.send({ k: 'fortplan', s: 'end', m });
      this.finish(m);
      return;
    }
    if (this.plan === 'silent' && !this.blown && this.host.bellRang()) {
      this.host.send({ k: 'fortplan', s: 'blown' });
      this.blow();
    }
    // Everyone walked off: the raid is called off.
    const r = this.table;
    if (this.host.playerPositions().every((p) => Math.hypot(p.x - r.x, p.z - r.z) > 260)) {
      this.host.send({ k: 'fortplan', s: 'end', m: 0 });
      this.finish(0);
    }
  }

  private begin(plan: Plan): void {
    this.plan = plan;
    this.countdown = -1;
    this.t = 0;
    this.host.sound(plan === 'loud' ? 'boom' : 'horn');
    this.host.banner(t('The raid begins!'), `${t(plan === 'loud' ? 'Loud' : 'Silent')} · ${t(plan === 'silent' ? 'Silent plan: in at the change of the watch — take the fort before the bell rings for double the reward' : 'Loud plan: the gate is blown, the road behind is cut — take the fort fast for half again')}`);
    if (!this.host.authority()) return;
    if (plan === 'loud') {
      this.host.blowGate();
      this.host.cutRoad();
    } else this.host.setWatch(RAIDPLAN.silent.watch);
  }

  private blow(): void {
    this.blown = true;
    this.host.setWatch(1);
    this.host.toast(`🔔 ${t('The plan is blown — fight it out!')}`);
  }

  private finish(m: number): void {
    const plan = this.plan;
    if (m > 1) {
      this.host.bonus(m - 1);
      this.host.sound('won');
      this.host.toast(`🗺 ${t('Raid bonus')} ×${m} · ${t(plan === 'silent' ? 'The plan held' : 'Taken fast')}`);
    }
    this.reset();
  }
}
