import { GYRO_PADS, GyroFilter, gyroPadKind, parseGyroReport, switchWakeReports, type GyroPad } from '../../shared/gyro';

/** The bits of WebHID the game uses (not every TypeScript DOM library has them). */
interface HidDevice {
  vendorId: number;
  productId: number;
  productName: string;
  opened: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: BufferSource): Promise<void>;
  addEventListener(type: 'inputreport', cb: (e: { reportId: number; data: DataView; timeStamp: number }) => void): void;
  removeEventListener(type: 'inputreport', cb: (e: { reportId: number; data: DataView; timeStamp: number }) => void): void;
}
interface Hid {
  getDevices(): Promise<HidDevice[]>;
  requestDevice(o: { filters: { vendorId: number; productId: number }[] }): Promise<HidDevice[]>;
  addEventListener(type: 'connect' | 'disconnect', cb: (e: { device: HidDevice }) => void): void;
}

function hid(): Hid | null {
  return (navigator as Navigator & { hid?: Hid }).hid ?? null;
}

/**
 * Gyro aiming (L2): reads the motion sensor of a DualShock 4, DualSense or
 * Switch Pro controller over WebHID. The desktop build grants those devices
 * by itself; in a browser the player connects one once from Settings.
 */
export class GyroReader {
  readonly filter = new GyroFilter();
  private device: HidDevice | null = null;
  kind: GyroPad | null = null;
  private last = 0;
  /** Samples seen (a controller that sends nothing is not really there). */
  samples = 0;

  get supported(): boolean {
    return hid() !== null;
  }

  get connected(): boolean {
    return this.device !== null && this.samples > 0;
  }

  get name(): string {
    return this.device?.productName ?? '';
  }

  /** Pick up a controller the page already may use, and follow plugging and unplugging. */
  async start(): Promise<void> {
    const h = hid();
    if (!h) return;
    h.addEventListener('connect', (e) => {
      if (!this.device && gyroPadKind(e.device.vendorId, e.device.productId)) void this.open(e.device);
    });
    h.addEventListener('disconnect', (e) => {
      if (e.device === this.device) this.drop();
    });
    try {
      const known = (await h.getDevices()).find((d) => gyroPadKind(d.vendorId, d.productId));
      if (known) await this.open(known);
    } catch {
      // No permission yet (browser): Settings has a button.
    }
  }

  /** Ask for a controller (needs a click: the browser shows its device picker). */
  async request(): Promise<boolean> {
    const h = hid();
    if (!h) return false;
    try {
      const [d] = await h.requestDevice({ filters: GYRO_PADS.map(({ vendorId, productId }) => ({ vendorId, productId })) });
      if (!d) return false;
      await this.open(d);
      return true;
    } catch {
      return false;
    }
  }

  private async open(d: HidDevice): Promise<void> {
    const kind = gyroPadKind(d.vendorId, d.productId);
    if (!kind) return;
    this.drop();
    try {
      if (!d.opened) await d.open();
    } catch {
      return;
    }
    this.device = d;
    this.kind = kind;
    this.last = 0;
    this.samples = 0;
    d.addEventListener('inputreport', this.onReport);
    // The Switch Pro sends motion only once asked for it.
    if (kind === 'switch') for (const r of switchWakeReports()) await d.sendReport(0x01, r).catch(() => undefined);
  }

  private readonly onReport = (e: { reportId: number; data: DataView; timeStamp: number }): void => {
    if (!this.kind) return;
    const s = parseGyroReport(this.kind, e.reportId, e.data);
    if (!s) return;
    const now = e.timeStamp / 1000;
    const dt = this.last ? now - this.last : 0;
    this.last = now;
    this.samples++;
    this.filter.push(s, dt);
  };

  private drop(): void {
    if (this.device) this.device.removeEventListener('inputreport', this.onReport);
    this.device = null;
    this.kind = null;
    this.samples = 0;
    this.filter.reset();
  }

  /** Camera turn since the last call, radians. */
  take(sensitivity: number, invertX: boolean, invertY: boolean): { x: number; y: number } {
    return this.filter.take(sensitivity, invertX, invertY);
  }
}

/**
 * In "auto", the game's own gyro stays out of the way when Steam Input is
 * already translating the controller (the page then sees an Xbox pad while
 * a PlayStation or Nintendo controller is plugged in): Steam's layout owns
 * gyro there.
 */
export function steamInputOwnsPad(padId: string, kind: GyroPad | null): boolean {
  if (!kind || !padId) return false;
  const id = padId.toLowerCase();
  const sony = /054c|playstation|dualshock|dualsense|wireless controller/.test(id);
  const nintendo = /057e|pro controller|nintendo/.test(id);
  if (kind === 'switch') return !nintendo;
  return !sony;
}
