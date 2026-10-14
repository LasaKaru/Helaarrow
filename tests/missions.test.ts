import { describe, expect, it } from 'vitest';
describe('regattas', () => {
  it('lay every ring on open water', async () => {
    const { MISSIONS } = await import('../shared/missions');
    const { ZONES } = await import('../shared/zones');
    const { terrainHeight, setTerrainZone } = await import('../shared/terrain');
    let n = 0;
    for (const [zone, block] of Object.entries(MISSIONS)) {
      const w = ZONES[Number(zone) as keyof typeof ZONES].water;
      setTerrainZone(Number(zone));
      for (const d of block.missions.filter((m) => m.type === 'regatta')) {
        n++;
        expect(w, d.id).toBeDefined();
        for (const [x, z] of d.points) expect(terrainHeight(x, z), `${d.id} @ ${x},${z}`).toBeLessThan(w!.level - 1);
      }
    }
    expect(n).toBeGreaterThanOrEqual(3);
  });
});

describe('investigations', () => {
  it('each case has clues, suspects and a culprit among them', async () => {
    const { MISSIONS } = await import('../shared/missions');
    const cases = Object.values(MISSIONS).flatMap((b) => b.missions).filter((m) => m.type === 'investigate');
    expect(cases.length).toBeGreaterThanOrEqual(4);
    for (const c of cases) {
      expect(c.clues?.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.suspects?.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.culprit, c.id).toBeGreaterThanOrEqual(0);
      expect(c.culprit!, c.id).toBeLessThan(c.suspects!.length);
    }
  });
});
