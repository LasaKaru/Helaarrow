import { describe, expect, it } from 'vitest';
import { ServerSim } from '../server/sim/ServerSim';
import { RoomServer, type Conn } from '../server/rooms';
import { DEFAULT_LOOK, PROTOCOL_VERSION, type ServerMessage, type AvatarState } from '../shared/protocol';
import { ZoneId, setTerrainZone, terrainHeight } from '../shared/terrain';
import { EnemyKind } from '../shared/rules';

const avatar = (x: number, z: number, h = 100): AvatarState => {
  setTerrainZone(ZoneId.Meadows);
  return { p: [x, terrainHeight(x, z), z], y: 0, ap: 0, sp: 0, f: 1, d: 0, i: 0, h };
};

describe('ServerSim', () => {
  it('runs a banner siege: waves spawn, hits kill, the site falls blue', () => {
    const out: ServerMessage[] = [];
    const sim = new ServerSim(ZoneId.Meadows, 'campaign', { broadcast: (m) => out.push(m) });
    const s = sim.sites[0];
    sim.onState('a', avatar(s.x + 2, s.z));
    sim.onEvent('a', { k: 'plant', site: 0 });
    expect(sim.phase).toBe('siege');
    let guard = 0;
    while (s.state === 1 && guard++ < 20000) {
      sim.tick(0.05);
      // The archer banishes everything that is up and keeps healthy.
      for (const e of sim.enemies.values()) if (e.state !== 0 && e.state !== 7) sim.onEvent('a', { k: 'hit', e: e.id, dmg: 400, i: 0, head: false, dir: [0, 0, 1] });
      sim.onState('a', avatar(s.x + 2, s.z));
    }
    expect(s.state).toBe(2);
    expect(sim.kills).toBeGreaterThan(10);
    expect(out.some((m) => m.t === 'ev' && m.e.k === 'kill' && m.e.by === 'a')).toBe(true);
    sim.tick(0.15); // let the next snapshot go out
    const world = out.filter((m) => m.t === 'world').pop();
    expect(world && world.t === 'world' && world.w.sites[0].s).toBe(2);
  });

  it('Yakshas hunt the nearest archer and hurt them in reach', () => {
    const out: ServerMessage[] = [];
    const sim = new ServerSim(ZoneId.Meadows, 'campaign', { broadcast: (m) => out.push(m) }, () => 0.5);
    sim.onState('a', avatar(0, 0));
    setTerrainZone(ZoneId.Meadows);
    const e = sim.spawn(EnemyKind.Grunt, 12, 0, -1);
    for (let i = 0; i < 200; i++) sim.tick(0.05);
    expect(Math.hypot(e.x, e.z)).toBeLessThan(3);
    expect(out.some((m) => m.t === 'ev' && m.e.k === 'hurt' && m.e.to === 'a')).toBe(true);
  });

  it('dedicated rooms make the server the host and feed it hits', () => {
    const rs = new RoomServer();
    const inbox: ServerMessage[] = [];
    const conn: Conn = { send: (m) => inbox.push(m), close: () => undefined };
    const m = rs.connect(conn);
    rs.handle(m, { t: 'hello', v: PROTOCOL_VERSION, room: '', name: 'A', look: DEFAULT_LOOK, meta: { mode: 'campaign', zone: 0, pub: false, ded: true } });
    const w = inbox.find((x) => x.t === 'welcome');
    expect(w && w.t === 'welcome' && w.host).toBe('srv');
    const room = [...rs.rooms.values()][0];
    expect(room.sim).not.toBeNull();
    rs.handle(m, { t: 'state', s: avatar(0, -60) });
    rs.handle(m, { t: 'ev', e: { k: 'spawn', kind: 0, p: [5, -60] } });
    expect(room.sim!.enemies.size).toBe(1);
    rs.tick(0.2);
    expect(inbox.some((x) => x.t === 'world')).toBe(true);
  });
});
