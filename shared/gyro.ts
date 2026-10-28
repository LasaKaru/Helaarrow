/**
 * Gyro aiming (L2): reading the motion sensor of PlayStation and Nintendo
 * controllers (WebHID input reports), calibrating its drift away, and
 * turning angular speed into camera turns. Pure, so it is unit-testable.
 *
 * Xbox controllers have no gyro. Steam Deck and controllers under Steam
 * Input get gyro from Steam itself (a "gyro to joystick camera" layout on
 * the aim trigger), which the game sees as the right stick.
 */

export type GyroPad = 'ds4' | 'dualsense' | 'switch';

/** USB vendor / product ids of controllers with a gyro the game can read. */
export const GYRO_PADS: { vendorId: number; productId: number; kind: GyroPad }[] = [
  { vendorId: 0x054c, productId: 0x05c4, kind: 'ds4' },
  { vendorId: 0x054c, productId: 0x09cc, kind: 'ds4' },
  { vendorId: 0x054c, productId: 0x0ba0, kind: 'ds4' },
  { vendorId: 0x054c, productId: 0x0ce6, kind: 'dualsense' },
  { vendorId: 0x054c, productId: 0x0df2, kind: 'dualsense' },
  { vendorId: 0x057e, productId: 0x2009, kind: 'switch' },
];

export function gyroPadKind(vendorId: number, productId: number): GyroPad | null {
  return GYRO_PADS.find((p) => p.vendorId === vendorId && p.productId === productId)?.kind ?? null;
}

/** Angular speed in degrees per second: x = pitch (nose up +), y = yaw (turn left +), z = roll. */
export interface GyroSample {
  x: number;
  y: number;
  z: number;
}

/** Degrees per second per raw count: ±2000 °/s over int16 (Sony), and Nintendo's 0.07 °/s. */
const SONY_DPS = 2000 / 32767;
const SWITCH_DPS = 4588 / 65535;

function i16(d: DataView, o: number): number {
  return o + 1 < d.byteLength ? d.getInt16(o, true) : 0;
}

/**
 * One input report (WebHID gives the report id apart from the data).
 * Returns null for reports that carry no motion.
 */
export function parseGyroReport(kind: GyroPad, reportId: number, d: DataView): GyroSample | null {
  if (kind === 'ds4') {
    // USB 0x01; Bluetooth 0x11 has two extra bytes in front.
    const base = reportId === 0x01 ? 12 : reportId === 0x11 ? 14 : -1;
    if (base < 0 || d.byteLength < base + 6) return null;
    return { x: i16(d, base) * SONY_DPS, y: i16(d, base + 2) * SONY_DPS, z: i16(d, base + 4) * SONY_DPS };
  }
  if (kind === 'dualsense') {
    // USB 0x01; Bluetooth 0x31 has one extra byte in front.
    const base = reportId === 0x01 ? 15 : reportId === 0x31 ? 16 : -1;
    if (base < 0 || d.byteLength < base + 6) return null;
    return { x: i16(d, base) * SONY_DPS, y: i16(d, base + 2) * SONY_DPS, z: i16(d, base + 4) * SONY_DPS };
  }
  // Switch Pro, full report 0x30: three IMU frames of accel xyz + gyro xyz; average the gyro of all three.
  if (reportId !== 0x30 || d.byteLength < 12 + 36) return null;
  let x = 0, y = 0, z = 0;
  for (let f = 0; f < 3; f++) {
    const o = 12 + f * 12 + 6;
    x += i16(d, o);
    y += i16(d, o + 2);
    z += i16(d, o + 4);
  }
  // The Switch's gyro axes: x roll, y pitch, z yaw.
  return { x: (y / 3) * SWITCH_DPS, y: (z / 3) * SWITCH_DPS, z: (x / 3) * SWITCH_DPS };
}

/** Output reports that wake the Switch Pro's IMU and full reports (subcommands 0x40 and 0x03). */
export function switchWakeReports(): Uint8Array<ArrayBuffer>[] {
  const rumble = [0x00, 0x01, 0x40, 0x40, 0x00, 0x01, 0x40, 0x40];
  return [
    new Uint8Array([0, ...rumble, 0x40, 0x01]),
    new Uint8Array([1, ...rumble, 0x03, 0x30]),
  ];
}

/**
 * Turns angular speed into camera turns, with drift calibration: while the
 * controller is still, its average reading is the bias and is subtracted.
 * A small deadzone keeps a resting hand from wobbling the view.
 */
export class GyroFilter {
  private bias: GyroSample = { x: 0, y: 0, z: 0 };
  private still = 0;
  /** Calibrated once the controller has rested about a second. */
  calibrated = false;
  /** Accumulated turn since the last take(), radians: x = right, y = down (like the mouse). */
  private acc = { x: 0, y: 0 };

  /** Feed one sample covering `dt` seconds. */
  push(s: GyroSample, dt: number): void {
    if (!(dt > 0) || dt > 0.25) return;
    const rx = s.x - this.bias.x, ry = s.y - this.bias.y, rz = s.z - this.bias.z;
    const speed = Math.hypot(rx, ry, rz);
    // Resting: learn the bias (fast at first, then slowly so a held aim isn't eaten).
    if (speed < 3) {
      this.still += dt;
      const k = Math.min(1, dt * (this.calibrated ? 0.6 : 4));
      this.bias.x += rx * k;
      this.bias.y += ry * k;
      this.bias.z += rz * k;
      if (this.still > 1) this.calibrated = true;
    } else this.still = 0;
    // Soft deadzone, then degrees to radians. Turning left (yaw +) turns the view left (x −); nose up looks up (y −).
    const dz = (v: number): number => (Math.abs(v) < 0.6 ? 0 : v - Math.sign(v) * 0.6);
    const toRad = Math.PI / 180;
    this.acc.x += -dz(ry) * toRad * dt;
    this.acc.y += -dz(rx) * toRad * dt;
  }

  /** The turn since last time (radians), scaled by sensitivity; resets the accumulator. */
  take(sensitivity: number, invertX = false, invertY = false): { x: number; y: number } {
    const out = { x: this.acc.x * sensitivity * (invertX ? -1 : 1), y: this.acc.y * sensitivity * (invertY ? -1 : 1) };
    this.acc.x = this.acc.y = 0;
    return out;
  }

  reset(): void {
    this.acc.x = this.acc.y = 0;
  }
}

/** Rumble for the bow (L2): a heartbeat that quickens and strengthens as the string comes back. */
export function drawRumble(draw: number, perfectOpen: boolean): { strong: number; weak: number; every: number } {
  const d = Math.max(0, Math.min(1, draw));
  if (perfectOpen) return { strong: 0.35, weak: 0.6, every: 0.09 };
  return { strong: d * d * 0.18, weak: 0.08 + d * 0.32, every: 0.32 - d * 0.18 };
}
