import { classifyAdapter, classifyGpu, type GpuInfo } from '../../shared/gpuTier';

/** What the last detection found, for the settings screen (K2). */
export let detectedGpu: GpuInfo | null = null;

function isMobile(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports a Mac; a touch-only Mac is an iPad.
  return /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** The renderer and vendor strings WebGL reports (unmasked where the browser allows it). */
function webglStrings(): { renderer: string; vendor: string } {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    if (!gl) return { renderer: '', vendor: '' };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    const vendor = String(gl.getParameter(dbg ? dbg.UNMASKED_VENDOR_WEBGL : gl.VENDOR) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { renderer, vendor };
  } catch {
    return { renderer: '', vendor: '' };
  }
}

/** WebGPU's adapter info, when the browser offers it (vendor and architecture, no model name). */
async function adapterInfo(): Promise<{ vendor: string; architecture: string } | null> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(o?: object): Promise<{ info?: { vendor: string; architecture: string } } | null> } }).gpu;
  if (!gpu) return null;
  try {
    const adapter = await Promise.race([gpu.requestAdapter({ powerPreference: 'high-performance' }), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
    return adapter?.info ?? null;
  } catch {
    return null;
  }
}

/** Find out which graphics card the game runs on (K2). */
export async function detectGpu(): Promise<GpuInfo> {
  const mobile = isMobile();
  const { renderer, vendor } = webglStrings();
  let info = classifyGpu(renderer, vendor, { mobile });
  if (!info.known) {
    const a = await adapterInfo();
    const byAdapter = a ? classifyAdapter(a.vendor, a.architecture) : null;
    if (byAdapter) info = { ...byAdapter, label: info.label !== 'Unknown' && !/^webkit/i.test(info.label) ? info.label : byAdapter.label };
  }
  detectedGpu = info;
  return info;
}
