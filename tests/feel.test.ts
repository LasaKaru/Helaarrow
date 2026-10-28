import { describe, expect, it } from 'vitest';
import { GyroFilter, drawRumble, gyroPadKind, parseGyroReport, switchWakeReports } from '../shared/gyro';
import { steamInputOwnsPad } from '../src/core/Gyro';
import { ARROW_CAM, ArrowCamState, arrowCamWorthy, flightSlow, followPose, impactPose } from '../shared/arrowcam';

// L2: gyro aiming and bow rumble. L3: the arrow cam.

/** A report with int16 gyro values at `at` (little-endian), the rest zero. */
function report(len: number, at: number, x: number, y: number, z: number): DataView {
  const d = new DataView(new ArrayBuffer(len));
  d.setInt16(at, x, true);
  d.setInt16(at + 2, y, true);
  d.setInt16(at + 4, z, true);
  return d;
}

describe('gyro reports (L2)', () => {
  it('knows the controllers with a gyro', () => {
    expect(gyroPadKind(0x054c, 0x0ce6)).toBe('dualsense');
    expect(gyroPadKind(0x054c, 0x09cc)).toBe('ds4');
    expect(gyroPadKind(0x057e, 0x2009)).toBe('switch');
    expect(gyroPadKind(0x045e, 0x02ea)).toBeNull(); // Xbox: no gyro
  });

  it('reads DualShock 4 and DualSense motion over USB and Bluetooth', () => {
    const dps = 2000 / 32767;
    expect(parseGyroReport('ds4', 0x01, report(64, 12, 1000, -500, 0))).toEqual({ x: 1000 * dps, y: -500 * dps, z: 0 });
    expect(parseGyroReport('ds4', 0x11, report(78, 14, 0, 820, 0))!.y).toBeCloseTo(820 * dps);
    expect(parseGyroReport('dualsense', 0x01, report(64, 15, 0, 1638, 0))!.y).toBeCloseTo(100, 0);
    expect(parseGyroReport('dualsense', 0x31, report(78, 16, 1638, 0, 0))!.x).toBeCloseTo(100, 0);
    // Other reports carry no motion.
    expect(parseGyroReport('ds4', 0x05, report(64, 12, 1, 1, 1))).toBeNull();
    expect(parseGyroReport('dualsense', 0x01, new DataView(new ArrayBuffer(10)))).toBeNull();
  });

  it('reads the Switch Pro’s three IMU frames and wakes it first', () => {
    const d = new DataView(new ArrayBuffer(64));
    for (let f = 0; f < 3; f++) {
      const o = 12 + f * 12 + 6;
      d.setInt16(o + 2, 1430, true); // pitch
      d.setInt16(o + 4, -1430, true); // yaw
    }
    const s = parseGyroReport('switch', 0x30, d)!;
    expect(s.x).toBeCloseTo(100, 0);
    expect(s.y).toBeCloseTo(-100, 0);
    expect(parseGyroReport('switch', 0x3f, d)).toBeNull();
    const wake = switchWakeReports();
    expect(wake.map((r) => [r[9], r[10]])).toEqual([[0x40, 0x01], [0x03, 0x30]]);
  });
});

describe('gyro filter (L2)', () => {
  it('learns the resting drift, then turns the view with the controller', () => {
    const f = new GyroFilter();
    // A controller on the table that drifts 1.5 °/s in yaw.
    for (let i = 0; i < 250; i++) f.push({ x: 0, y: 1.5, z: 0 }, 1 / 250);
    f.take(1);
    expect(f.calibrated).toBe(true);
    for (let i = 0; i < 250; i++) f.push({ x: 0, y: 1.5, z: 0 }, 1 / 250);
    expect(Math.abs(f.take(1).x)).toBeLessThan(0.002);
    // Turn left at 90 °/s for half a second: the view turns left about 45°.
    for (let i = 0; i < 125; i++) f.push({ x: 0, y: 91.5, z: 0 }, 1 / 250);
    const turn = f.take(1);
    expect(turn.x).toBeLessThan(0);
    expect((-turn.x * 180) / Math.PI).toBeGreaterThan(40);
    expect((-turn.x * 180) / Math.PI).toBeLessThan(46);
    // Nose up looks up; sensitivity and invert apply.
    for (let i = 0; i < 50; i++) f.push({ x: 60, y: 1.5, z: 0 }, 1 / 250);
    const up = f.take(2, false, true);
    expect(up.y).toBeGreaterThan(0);
  });

  it('ignores dropped or stalled timing', () => {
    const f = new GyroFilter();
    f.push({ x: 0, y: 500, z: 0 }, 0);
    f.push({ x: 0, y: 500, z: 0 }, 2);
    expect(f.take(1)).toEqual({ x: 0, y: 0 });
  });

  it('leaves the gyro to Steam Input when Steam already translates the controller', () => {
    expect(steamInputOwnsPad('Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'dualsense')).toBe(true);
    expect(steamInputOwnsPad('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'dualsense')).toBe(false);
    expect(steamInputOwnsPad('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'switch')).toBe(false);
    expect(steamInputOwnsPad('', 'ds4')).toBe(false);
    expect(steamInputOwnsPad('Xbox Wireless Controller', null)).toBe(false);
  });
});

describe('bow rumble (L2)', () => {
  it('quickens and strengthens as the string comes back, and buzzes in the perfect window', () => {
    const light = drawRumble(0.1, false), full = drawRumble(1, false), perfect = drawRumble(1, true);
    expect(full.weak).toBeGreaterThan(light.weak);
    expect(full.every).toBeLessThan(light.every);
    expect(perfect.every).toBeLessThan(full.every);
    expect(perfect.strong).toBeGreaterThan(full.strong);
  });
});

describe('arrow cam (L3)', () => {
  it('rides long headshots and wave-ending shots only', () => {
    expect(arrowCamWorthy({ distance: 35, head: true, lastOfWave: false, bossFinisher: false })).toBe(true);
    expect(arrowCamWorthy({ distance: 15, head: true, lastOfWave: false, bossFinisher: false })).toBe(false);
    expect(arrowCamWorthy({ distance: 15, head: false, lastOfWave: true, bossFinisher: false })).toBe(true);
    expect(arrowCamWorthy({ distance: 5, head: true, lastOfWave: true, bossFinisher: false })).toBe(false);
    expect(arrowCamWorthy({ distance: 12, head: false, lastOfWave: false, bossFinisher: true })).toBe(true);
    expect(arrowCamWorthy({ distance: 60, head: false, lastOfWave: false, bossFinisher: false })).toBe(false);
  });

  it('slows the world so any flight lands in about two seconds', () => {
    expect(flightSlow(0.1)).toBe(ARROW_CAM.slow);
    expect(flightSlow(0.8)).toBeCloseTo(0.4);
    expect(flightSlow(3)).toBe(0.6);
  });

  it('flight, impact hold, back to play; then a cooldown', () => {
    const c = new ArrowCamState();
    expect(c.start(0.8)).toBe(true);
    expect(c.start(0.8)).toBe(false);
    expect(c.timeScale()).toBeCloseTo(0.4);
    for (let i = 0; i < 60; i++) c.update(1 / 60, false, false);
    expect(c.phase).toBe('flight');
    c.update(1 / 60, true, false);
    expect(c.phase).toBe('impact');
    expect(c.timeScale()).toBeLessThan(0.5);
    for (let i = 0; i < 60; i++) c.update(1 / 60, true, false);
    expect(c.phase).toBe('idle');
    expect(c.timeScale()).toBe(1);
    expect(c.start(0.5)).toBe(false); // cooling down
    for (let i = 0; i < ARROW_CAM.cooldown * 60 + 2; i++) c.update(1 / 60, false, false);
    expect(c.start(0.5)).toBe(true);
    c.update(1 / 60, false, true); // the player skips
    expect(c.phase).toBe('idle');
  });

  it('never runs longer than its limit, even if the arrow never lands', () => {
    const c = new ArrowCamState();
    c.start(10);
    for (let i = 0; i < ARROW_CAM.maxReal * 60 + 2; i++) c.update(1 / 60, false, false);
    expect(c.active).toBe(false);
  });

  it('frames the arrow from behind and the hit from the side it came in', () => {
    const f = followPose({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: 50 }, 1);
    expect(f.eye.z).toBeLessThan(0);
    expect(f.eye.y).toBeGreaterThan(2);
    expect(f.target.z).toBeGreaterThan(0);
    const i0 = impactPose({ x: 10, y: 1, z: 10 }, { x: 0, y: 0, z: 1 }, 0, 1);
    expect(Math.hypot(i0.eye.x - 10, i0.eye.z - 10)).toBeCloseTo(3.4);
    expect(i0.eye.z).toBeLessThan(10);
    expect(i0.target).toEqual({ x: 10, y: 1.2, z: 10 });
  });
});
