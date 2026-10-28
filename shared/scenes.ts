/**
 * Scene composer (J2): turns a chapter's authored cutscene — landmark
 * camera moves plus lines — into a staged one. Pure, so tests can check
 * every scene in the campaign.
 *
 *  - A line spoken by a quest-giver of this land becomes on-screen
 *    dialogue at the giver's spot: the hero walks up, then the camera
 *    cuts over the shoulder (and pushes in) on whoever is speaking.
 *  - Villains of the Red Quill and companion heroes are cast in their own
 *    looks; a Warden who speaks looms up with a roar, from below.
 *  - Narration (the Scribe, Rhea's letters) plays over shots of the hero.
 *  - Landmark shots keep their authored camera.
 *  - The first chapter of an act opens on the act's title card; a chapter
 *    that ends on a Warden closes on the hero, triumphant.
 */
import { ACTS, type Chapter, type CutLine, type CutShot, type Cutscene, type StoryStep } from './story';
import { MISSIONS, type MissionDef, type NpcDef } from './missions';
import { ZONES } from './zones';
import { VILLAINS } from './villains';
import { HEROES } from './heroes';
import { lineSeconds, type CutActor, type Frame } from './cinema';
import type { PlayerLook } from './protocol';
import type { ZoneId } from './terrain';

export type SpeakerRole =
  | { role: 'npc'; npc: NpcDef }
  | { role: 'figure'; look: PlayerLook; villain: boolean; scale: number }
  | { role: 'boss' }
  | { role: 'narrator' };

/** Who a speaker is in this land: a quest-giver here, a villain or companion, the Warden, or a narrator. */
export function speakerRole(speaker: string, zone: ZoneId): SpeakerRole {
  const npcs = MISSIONS[zone]?.npcs ?? [];
  const s = speaker.toLowerCase();
  const first = s.split(' ')[0];
  const npc = npcs.find((n) => n.name.toLowerCase() === s) ?? (first.length > 3 ? npcs.find((n) => n.name.toLowerCase().split(' ')[0] === first) : undefined);
  if (npc) return { role: 'npc', npc };
  const v = VILLAINS[speaker];
  if (v) return { role: 'figure', look: v.look, villain: true, scale: v.scale };
  const hero = HEROES.find((h) => h.name.toLowerCase() === s);
  if (hero) return { role: 'figure', look: hero.look, villain: false, scale: 1 };
  const boss = ZONES[zone]?.bossName ?? '';
  if (boss && boss.split(',')[0].toLowerCase() === speaker.split(',')[0].toLowerCase()) return { role: 'boss' };
  return { role: 'narrator' };
}

export interface ComposeContext {
  kind: 'intro' | 'outro';
  chapter?: Chapter;
  /** The chapter opens a new act (its intro gets the act's title card). */
  firstOfAct?: boolean;
}

const idOf = (speaker: string): string => speaker.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Upgrade an authored chapter cutscene into a staged one (see the module notes). */
export function cinematize(sc: Cutscene, ctx: ComposeContext): Cutscene {
  if (sc.cast?.length) return sc;
  const zone = sc.zone;
  const lines = sc.shots.flatMap((s) => (s.player ? s.lines ?? [] : []));
  const talkers = new Map<string, SpeakerRole>();
  for (const l of lines) if (!talkers.has(l.speaker)) talkers.set(l.speaker, speakerRole(l.speaker, zone));
  const out: CutShot[] = [];
  const cast: CutActor[] = [];
  let anchored = true;
  let music: Cutscene['music'];
  const hasTalk = sc.shots.some((s) => s.player && s.lines?.length);
  if (hasTalk) {
    // Where the conversation happens: at the first quest-giver who speaks, else wherever the hero stands.
    const giver = [...talkers.values()].find((r): r is Extract<SpeakerRole, { role: 'npc' }> => r.role === 'npc');
    let hx = 0, hz = 0, fx = 0, fz = 1;
    if (giver) {
      anchored = false;
      const n = giver.npc;
      fx = Math.sin(n.yaw);
      fz = Math.cos(n.yaw);
      hx = n.pos[0] + fx * 2.3;
      hz = n.pos[1] + fz * 2.3;
      // The hero looks back at the giver.
      fx = -fx;
      fz = -fz;
    }
    // Perpendicular, for people standing to the side.
    const px = -fz, pz = fx;
    cast.push({ id: 'hero', kind: 'hero', at: [hx - fx * 3, hz - fz * 3], face: giver ? idOf(giver.npc.name) : undefined });
    let sideSlot = 0;
    for (const [speaker, r] of talkers) {
      const id = idOf(speaker);
      if (r.role === 'npc') {
        if (cast.some((c) => c.id === id)) continue;
        // The first giver stands at their own spot; others gather beside them.
        const own = giver && r.npc.id === giver.npc.id;
        cast.push({ id, kind: 'npc', npc: r.npc.id, name: speaker, face: 'hero', ...(own ? {} : { at: [hx + fx * 2.3 + px * (1.6 + sideSlot++ * 1.3), hz + fz * 2.3 + pz * (1.6 + sideSlot * 1.3)] as [number, number] }) });
      } else if (r.role === 'figure') {
        // Villains face the hero from a few steps off; companions stand at the hero's shoulder.
        const at: [number, number] = r.villain ? [hx + fx * 5 - px * 1.2, hz + fz * 5 - pz * 1.2] : [hx - px * 1.4, hz - pz * 1.4];
        cast.push({ id, kind: 'npc', look: r.look, name: speaker, at, face: 'hero', scale: r.scale, mood: r.villain ? 'fierce' : undefined });
      } else if (r.role === 'boss') {
        cast.push({ id, kind: 'warden', name: speaker, at: [hx + fx * 15 + px * 3, hz + fz * 15 + pz * 3], face: 'hero' });
        music = 'tension';
      }
    }
    // A short establishing shot: the hero walks up to whoever they are meeting.
    const meet = cast.find((c) => c.id !== 'hero' && c.kind === 'npc');
    let firstTalk = true;
    let beat = 0;
    for (const shot of sc.shots) {
      if (!shot.player || !shot.lines?.length) {
        out.push(shot);
        continue;
      }
      if (firstTalk) {
        firstTalk = false;
        const hero = cast[0];
        const walk = { id: 'hero', walkTo: [hx, hz] as [number, number] };
        if (meet) out.push({ dur: 2.4, frame: { kind: 'two', a: 'hero', b: meet.id, side: 1, move: 'drift' }, act: [walk], cut: out.length ? 'white' : undefined });
        else {
          // Nobody to walk up to: the hero steps forward and the camera finds them.
          hero.at = [hx - fx * 1.5, hz - fz * 1.5];
          out.push({ dur: 2, frame: { kind: 'track', a: 'hero', side: 1 }, act: [{ id: 'hero', walkTo: [hx + fx * 0.5, hz + fz * 0.5] }] });
        }
      }
      const per = shot.dur / shot.lines.length;
      for (const l of shot.lines) out.push(lineShot(l, per, talkers.get(l.speaker)!, beat++, meet?.id ?? null));
    }
  } else out.push(...sc.shots);
  // A Warden or villain speaking over a landmark shot appears where the shot looks, facing the camera.
  for (let i = 0; i < out.length; i++) {
    const shot = out[i];
    if (shot.player || shot.frame || !shot.look || !shot.lines?.length) continue;
    const l = shot.lines[0];
    const r = speakerRole(l.speaker, zone);
    if (r.role !== 'boss' && !(r.role === 'figure' && r.villain)) continue;
    const id = idOf(l.speaker);
    if (!cast.some((c) => c.id === id)) {
      const from = shot.from ?? shot.look;
      const face: [number, number] = [from[0], from[2]];
      if (r.role === 'boss') cast.push({ id, kind: 'warden', name: l.speaker, at: [shot.look[0], shot.look[2]], abs: true, face });
      else cast.push({ id, kind: 'npc', look: r.look, scale: r.scale, name: l.speaker, at: [shot.look[0], shot.look[2]], abs: true, face, mood: 'fierce' });
    }
    out[i] = { ...shot, act: [...(shot.act ?? []), { id, pose: r.role === 'boss' ? 'roar' : 'point' }], cue: shot.cue ?? (r.role === 'boss' ? 'roar' : 'drum'), cut: shot.cut ?? 'black' };
    if (r.role === 'boss') music = 'tension';
  }
  // Bookends.
  const ch = ctx.chapter;
  if (ctx.kind === 'intro' && ctx.firstOfAct && ch && out.length) out[0] = { ...out[0], card: { title: ACTS[ch.act] ?? ch.title } };
  if (ctx.kind === 'outro' && ch && ch.steps.at(-1)?.goal.kind === 'warden') {
    if (!cast.some((c) => c.id === 'hero')) cast.push({ id: 'hero', kind: 'hero' });
    out.push({ dur: 3.2, frame: { kind: 'orbit', a: 'hero', side: 1, dist: 0.9 }, act: [{ id: 'hero', pose: 'cheer', mood: 'happy' }], cut: 'white', cue: 'swell' });
  }
  return { zone, shots: out, cast: cast.length ? cast : undefined, anchored: cast.length ? anchored : undefined, music };
}

/** One spoken line, framed by who is speaking. */
function lineShot(l: CutLine, dur: number, r: SpeakerRole, beat: number, partner: string | null): CutShot {
  const side = (beat % 2 === 0 ? 1 : -1) as 1 | -1;
  const id = idOf(l.speaker);
  const base = { dur, lines: [l], cut: 'hard' as const };
  if (r.role === 'boss') {
    return { ...base, frame: { kind: 'low', a: id, side, move: 'push' }, act: [{ id, pose: 'roar' }, { id: 'hero', face: id, pose: 'draw' }], cut: 'black', cue: beat === 0 ? 'roar' : undefined, shake: 0.03 };
  }
  if (r.role === 'narrator') {
    // Over the hero: alternate a slow orbit and a low angle — or, with someone facing the hero, side-on to both.
    const frame: Frame = partner ? { kind: 'two', a: 'hero', b: partner, side, move: 'drift' } : beat % 2 === 0 ? { kind: 'orbit', a: 'hero', side, dist: 1.1 } : { kind: 'low', a: 'hero', side, move: 'push' };
    return { ...base, frame, act: [{ id: 'hero', pose: beat % 3 === 2 ? 'lookout' : 'idle' }] };
  }
  // A conversation: over the listener's shoulder, every third line a close push-in.
  const frame: Frame = beat % 3 === 2 ? { kind: 'close', a: '@speaker', side, move: 'push' } : { kind: 'ots', a: '@speaker', b: '@listener', side };
  return { ...base, frame, act: r.role === 'figure' && r.villain ? [{ id, pose: 'point' }] : undefined };
}

export interface CheckpointContext {
  zone: ZoneId;
  /** Where the hero stands, and which way they face. */
  hero: [number, number];
  heroYaw: number;
  /** Where the next objective is, if it is in this land. */
  target: [number, number] | null;
}

/** Where a step sends the hero, when the step itself knows (the HUD works out banners and live targets). */
export function stepTarget(step: StoryStep, zone: ZoneId): [number, number] | null {
  const g = step.goal;
  switch (g.kind) {
    case 'reach': case 'trial': case 'viewpoint': case 'assassinate': return [g.x, g.z];
    case 'warden': return ZONES[zone].boss;
    case 'talk': return MISSIONS[zone].npcs.find((n) => n.id === g.npc)?.pos ?? null;
    case 'mission': return MISSIONS[zone].npcs.find((n) => n.mission === g.id)?.pos ?? null;
    default: return null;
  }
}

/**
 * A checkpoint scene (J3): a beat that fits what was just done, then the
 * camera rising past the hero toward the next objective under its title
 * card. Null when there is nothing worth stopping the game for.
 */
export function checkpointScene(done: StoryStep, next: StoryStep | null, c: CheckpointContext): Cutscene | null {
  const shots: CutShot[] = [];
  const cast: CutActor[] = [];
  const [hx, hz] = c.hero;
  const t = c.target && Math.hypot(c.target[0] - hx, c.target[1] - hz) > 6 ? c.target : null;
  const face: [number, number] = t ?? [hx + Math.sin(c.heroYaw) * 10, hz + Math.cos(c.heroYaw) * 10];
  cast.push({ id: 'hero', kind: 'hero', at: [hx, hz], face });
  const g = done.goal;
  switch (g.kind) {
    case 'talk': {
      // The one you spoke to points the way; the hero bows.
      const npc = MISSIONS[c.zone].npcs.find((n) => n.id === g.npc);
      if (npc) {
        cast[0].face = 'npc';
        cast.push({ id: 'npc', kind: 'npc', npc: npc.id, face: 'hero' });
        shots.push({ dur: 2.6, frame: { kind: 'two', a: 'hero', b: 'npc', move: 'drift' }, act: [{ id: 'npc', pose: 'point', face }, { id: 'hero', pose: 'ayubowan' }] });
      }
      break;
    }
    case 'reach': case 'viewpoint': case 'assassinate':
      shots.push({ dur: 2.6, frame: { kind: 'orbit', a: 'hero', side: 1 }, act: [{ id: 'hero', pose: 'lookout' }], cue: 'whoosh' });
      break;
    case 'banish': case 'count': case 'trial':
      shots.push({ dur: 2.4, frame: { kind: 'low', a: 'hero', side: -1, move: 'push' }, act: [{ id: 'hero', pose: 'aim' }], slowmo: 0.4, cue: 'drum' });
      break;
    case 'banners':
      shots.push({ dur: 2.6, frame: { kind: 'orbit', a: 'hero', side: -1 }, act: [{ id: 'hero', pose: 'cheer', mood: 'happy' }], cue: 'horn' });
      break;
    case 'warden': case 'colossus':
      shots.push({ dur: 3, frame: { kind: 'orbit', a: 'hero', side: 1, dist: 0.9 }, act: [{ id: 'hero', pose: 'cheer', mood: 'happy' }], cue: 'swell', slowmo: 0.6 });
      break;
    default:
      break;
  }
  // The next objective, revealed from over the hero's shoulder.
  if (next && next.goal.kind !== 'zone' && t) {
    shots.push({
      dur: 3.6, frame: { kind: 'reveal', a: 'hero', b: [t[0], 5, t[1]] }, act: [{ id: 'hero', face: t, pose: 'idle' }],
      card: { title: next.text, sub: 'Next objective' }, cut: shots.length ? 'ink' : undefined,
    });
  }
  if (!shots.length) return null;
  return { zone: c.zone, shots, cast };
}

/** Hero and quest-giver, face to face at the giver's spot. */
function meeting(giver: NpcDef, hero: [number, number]): CutActor[] {
  return [
    { id: 'hero', kind: 'hero', at: hero, face: 'giver' },
    { id: 'giver', kind: 'npc', npc: giver.id, name: giver.name, face: 'hero' },
  ];
}

/**
 * A quest-giver's briefing (J4): the mission's title card over the two of
 * them, then the giver tells it, over the hero's shoulder. The accept prompt
 * follows when it ends.
 */
export function briefingScene(m: MissionDef, giver: NpcDef, hero: [number, number], zone: ZoneId): Cutscene {
  const line = { speaker: giver.name, text: m.pitch };
  return {
    zone, cast: meeting(giver, hero), shots: [
      { dur: 2.2, frame: { kind: 'two', a: 'hero', b: 'giver', move: 'drift' }, card: { title: m.title, sub: giver.role }, act: [{ id: 'giver', pose: 'wave' }] },
      { dur: lineSeconds(m.pitch), frame: { kind: 'ots', a: 'giver', b: 'hero', side: 1, move: 'push' }, lines: [line], cut: 'hard' },
    ],
  };
}

/** Accepting a mission (J4): the camera rises behind the hero toward where it leads. Null when it starts right here. */
export function missionStartScene(m: MissionDef, hero: [number, number], zone: ZoneId): Cutscene | null {
  const p = m.points[0];
  if (!p || Math.hypot(p[0] - hero[0], p[1] - hero[1]) < 10 || Math.hypot(p[0], p[1]) > 600) return null;
  return {
    zone, cast: [{ id: 'hero', kind: 'hero', at: hero, face: p }], shots: [
      { dur: 3.4, frame: { kind: 'reveal', a: 'hero', b: [p[0], 4, p[1]] }, card: { title: m.title, sub: m.objective }, cue: 'horn' },
    ],
  };
}

/**
 * A mission done (J4): the giver's thanks — face to face when they are
 * close, otherwise over the hero, triumphant — under the mission's card.
 */
export function missionDoneScene(m: MissionDef, giver: NpcDef | null, hero: [number, number], heroYaw: number, zone: ZoneId): Cutscene {
  const line = { speaker: giver?.name ?? '', text: m.done };
  const card = { title: 'Mission complete', sub: m.title };
  const near = giver && Math.hypot(giver.pos[0] - hero[0], giver.pos[1] - hero[1]) < 40;
  if (near) {
    return {
      zone, cast: meeting(giver, hero), shots: [
        { dur: 2, frame: { kind: 'two', a: 'hero', b: 'giver', side: -1 }, card, act: [{ id: 'hero', pose: 'cheer', mood: 'happy' }], cue: 'swell' },
        { dur: lineSeconds(m.done), frame: { kind: 'ots', a: 'giver', b: 'hero', side: -1, move: 'push' }, lines: [line], cut: 'hard', act: [{ id: 'hero', pose: 'idle', mood: 'happy' }] },
      ],
    };
  }
  return {
    zone, cast: [{ id: 'hero', kind: 'hero', at: hero, face: [hero[0] + Math.sin(heroYaw) * 10, hero[1] + Math.cos(heroYaw) * 10] }], shots: [
      { dur: Math.max(3, lineSeconds(m.done)), frame: { kind: 'orbit', a: 'hero', side: 1 }, card, lines: giver ? [line] : undefined, act: [{ id: 'hero', pose: 'cheer', mood: 'happy' }], cue: 'swell' },
    ],
  };
}

/** A boss's name card: the name, and its epithet after the comma. */
export function nameCard(full: string): { title: string; sub?: string } {
  const i = full.indexOf(',');
  return i < 0 ? { title: full } : { title: full.slice(0, i).trim(), sub: full.slice(i + 1).trim() };
}

/** World time all but stops during a reveal: the real boss waits while its stand-in performs. */
const HOLD = 0.02;

/**
 * A Warden descends (J5): the arena from above in thunder, the Warden
 * roaring from below under its name card, then the hero drawing over its
 * shoulder. `replaces` is the live Warden, hidden while its stand-in acts.
 */
export function wardenRevealScene(zone: ZoneId, boss: [number, number], hero: [number, number], replaces?: number): Cutscene {
  return {
    zone, music: 'tension', cast: [
      { id: 'warden', kind: 'warden', at: boss, face: 'hero', replaces },
      { id: 'hero', kind: 'hero', at: hero, face: 'warden', mood: 'focus' },
    ], shots: [
      { dur: 2.4, frame: { kind: 'aerial', a: 'warden', side: 1, dist: 0.8 }, cut: 'black', cue: 'thunder', slowmo: HOLD },
      { dur: 3, frame: { kind: 'low', a: 'warden', side: -1, move: 'push' }, card: nameCard(ZONES[zone].bossName), act: [{ id: 'warden', pose: 'roar' }], cue: 'roar', shake: 0.05, cut: 'hard', slowmo: HOLD },
      { dur: 2.4, frame: { kind: 'ots', a: 'hero', b: 'warden', side: 1, move: 'push' }, act: [{ id: 'hero', pose: 'draw' }], cue: 'drum', cut: 'hard', slowmo: HOLD },
    ],
  };
}

/** A land won back (J5): the hero, triumphant, as world time slows. */
export function victoryScene(zone: ZoneId, hero: [number, number], heroYaw: number): Cutscene {
  const ahead: [number, number] = [hero[0] + Math.sin(heroYaw) * 10, hero[1] + Math.cos(heroYaw) * 10];
  return {
    zone, music: 'swell', cast: [{ id: 'hero', kind: 'hero', at: hero, face: ahead }], shots: [
      { dur: 2.6, frame: { kind: 'low', a: 'hero', side: 1, move: 'push' }, act: [{ id: 'hero', pose: 'cheer', mood: 'happy' }], cue: 'swell', slowmo: 0.3 },
      { dur: 3.2, frame: { kind: 'aerial', a: 'hero', side: -1, move: 'pull' }, card: { title: 'VICTORY', sub: ZONES[zone].name }, cut: 'white', act: [{ id: 'hero', pose: 'rest' }] },
    ],
  };
}

/** A wanted champion squares up (J5): a low roar under its name and title, the hero ready. */
export function championScene(zone: ZoneId, name: string, title: string, pos: [number, number], hero: [number, number], replaces?: number): Cutscene {
  return {
    zone, music: 'tension', cast: [
      { id: 'champion', kind: 'brute', at: pos, face: 'hero', replaces, scale: 1.1 },
      { id: 'hero', kind: 'hero', at: hero, face: 'champion', mood: 'focus' },
    ], shots: [
      { dur: 2.8, frame: { kind: 'low', a: 'champion', side: 1, move: 'push' }, card: { title: name, sub: title }, act: [{ id: 'champion', pose: 'roar' }], cue: 'roar', cut: 'black', slowmo: HOLD },
      { dur: 2, frame: { kind: 'ots', a: 'hero', b: 'champion', side: -1 }, act: [{ id: 'hero', pose: 'draw' }], cut: 'hard', slowmo: HOLD },
    ],
  };
}

/** A champion's bounty claimed (J5). */
export function championClaimedScene(zone: ZoneId, name: string, hero: [number, number], heroYaw: number): Cutscene {
  const ahead: [number, number] = [hero[0] + Math.sin(heroYaw) * 10, hero[1] + Math.cos(heroYaw) * 10];
  return {
    zone, cast: [{ id: 'hero', kind: 'hero', at: hero, face: ahead }], shots: [
      { dur: 3, frame: { kind: 'orbit', a: 'hero', side: 1 }, card: { title: 'BOUNTY CLAIMED', sub: name }, act: [{ id: 'hero', pose: 'cheer', mood: 'happy' }], cue: 'swell', slowmo: 0.4 },
    ],
  };
}

/** A Red Quill villain steps out for the duel (J5): their phase title, their taunt, the hero ready. */
export function villainScene(zone: ZoneId, name: string, title: string, line: string, pos: [number, number], hero: [number, number], replaces?: number): Cutscene {
  const v = VILLAINS[name];
  return {
    zone, music: 'tension', cast: [
      { id: 'villain', kind: 'npc', look: v?.look, scale: v?.scale, name, at: pos, face: 'hero', mood: 'fierce', replaces },
      { id: 'hero', kind: 'hero', at: hero, face: 'villain', mood: 'focus' },
    ], shots: [
      { dur: 2.4, frame: { kind: 'low', a: 'villain', side: 1, move: 'push' }, card: title.toLowerCase() === name.toLowerCase() ? { title } : { title, sub: name }, act: [{ id: 'villain', pose: 'point' }], cue: 'drum', cut: 'black', slowmo: HOLD },
      { dur: Math.max(2.6, lineSeconds(line)), frame: { kind: 'ots', a: 'villain', b: 'hero', side: -1 }, lines: line ? [{ speaker: name, text: line }] : undefined, cut: 'hard', slowmo: HOLD },
      { dur: 1.8, frame: { kind: 'close', a: 'hero', side: 1, move: 'push' }, act: [{ id: 'hero', pose: 'draw' }], cut: 'hard', slowmo: HOLD },
    ],
  };
}

/**
 * A land's first arrival (J6): a high aerial under the land's name and
 * subtitle, sweeps past three of its landmarks under their names, then down
 * to the hero, looking out over it.
 */
export function flyoverScene(zone: ZoneId, hero: [number, number], heroYaw: number): Cutscene {
  const z = ZONES[zone];
  const shots: CutShot[] = [];
  // The opening aerial looks across the land's heart, from beyond its first landmark.
  const [, fx, fz] = z.pois[0] ?? ['', 0, 0];
  const cx = (fx + hero[0]) / 2, cz = (fz + hero[1]) / 2;
  const a0 = Math.atan2(cx - hero[0], cz - hero[1]) + Math.PI;
  shots.push({
    dur: 3.6, from: [cx + Math.sin(a0) * 260, 120, cz + Math.cos(a0) * 260], to: [cx + Math.sin(a0 + 0.25) * 210, 95, cz + Math.cos(a0 + 0.25) * 210],
    look: [cx, 10, cz], fov: 50, card: { title: z.name, sub: z.subtitle }, cut: 'black', cue: 'swell',
  });
  // Three landmarks, each from its own side, gliding in.
  z.pois.slice(0, 3).forEach(([name, x, pz], i) => {
    const a = i * 2.1 + zone * 0.7;
    shots.push({
      dur: 2.8, from: [x + Math.sin(a) * 110, 52, pz + Math.cos(a) * 110], to: [x + Math.sin(a + 0.35) * 78, 36, pz + Math.cos(a + 0.35) * 78],
      look: [x, 12, pz], lookTo: [x, 9, pz], fov: 46, card: { title: name }, cut: i === 0 ? 'white' : 'ink',
    });
  });
  // Down to the hero, looking out.
  const ahead: [number, number] = [hero[0] + Math.sin(heroYaw) * 30, hero[1] + Math.cos(heroYaw) * 30];
  shots.push({ dur: 2.6, frame: { kind: 'low', a: 'hero', side: 1, move: 'push' }, act: [{ id: 'hero', pose: 'lookout', face: ahead }], cut: 'white' });
  return { zone, shots, cast: [{ id: 'hero', kind: 'hero', at: hero, face: ahead }], music: 'swell' };
}

/**
 * "Previously…" (J7): continuing a save opens on the story so far — the
 * Scribe retells the last chapters (up to two) over shots of the hero
 * where they stand, then names the chapter now under way.
 */
export function recapScene(past: Chapter[], current: Chapter | null, zone: ZoneId, hero: [number, number], heroYaw: number): Cutscene {
  const shots: CutShot[] = [{ dur: 2.4, frame: { kind: 'aerial', a: 'hero', move: 'push' }, card: { title: 'Previously…' }, cut: 'black', cue: 'whoosh' }];
  const kinds: Frame['kind'][] = ['wide', 'orbit'];
  past.slice(-2).forEach((ch, i) => {
    shots.push({
      dur: lineSeconds(ch.synopsis) + 0.6, frame: { kind: kinds[i % 2], a: 'hero', side: i % 2 ? -1 : 1, move: 'drift' },
      card: { title: ch.title, sub: ACTS[ch.act] }, cut: 'ink', lines: [{ speaker: 'The Scribe', text: ch.synopsis }],
    });
  });
  const ahead: [number, number] = [hero[0] + Math.sin(heroYaw) * 30, hero[1] + Math.cos(heroYaw) * 30];
  shots.push(current
    ? { dur: lineSeconds(current.synopsis) + 0.8, frame: { kind: 'low', a: 'hero', move: 'push' }, act: [{ id: 'hero', pose: 'lookout', face: ahead }], card: { title: current.title, sub: ACTS[current.act] }, cut: 'white', cue: 'swell', lines: [{ speaker: 'The Scribe', text: current.synopsis }] }
    : { dur: 3, frame: { kind: 'low', a: 'hero', move: 'push' }, act: [{ id: 'hero', pose: 'lookout', face: ahead }], cut: 'white', cue: 'swell' });
  return { zone, shots, cast: [{ id: 'hero', kind: 'hero', at: hero, face: ahead }], music: 'swell' };
}
