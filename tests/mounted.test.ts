import { describe, expect, it } from 'vitest';
import { MOUNTED, MOUNTED_SWING, canFightFrom, chargeBonus } from '../shared/mounted';
import { MOUNTS } from '../src/vehicles/VehicleModels';

describe('mounted combat (F27)', () => {
  it('lets riders of horses and elephants fight, not carriage drivers', () => {
    expect(MOUNTS.filter(canFightFrom)).toEqual(['horse', 'elephant']);
    expect(canFightFrom('jeep')).toBe(false);
    // The Dandu Monara flies itself while its rider shoots (Act X).
    expect(canFightFrom('monara')).toBe(true);
  });

  it('rewards speed, within limits', () => {
    expect(chargeBonus(0)).toBe(1);
    expect(chargeBonus(10)).toBeCloseTo(1.5);
    expect(chargeBonus(100)).toBeCloseTo(1.6);
    expect(MOUNTED.arrowMomentum).toBeGreaterThan(1);
    expect(MOUNTED_SWING.reach).toBeGreaterThan(2.5);
  });
});
