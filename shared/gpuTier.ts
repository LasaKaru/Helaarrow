/**
 * Graphics card detection (K2): turn the GPU name the browser reports
 * (WEBGL_debug_renderer_info, or WebGPU adapter info) into a vendor, a
 * performance tier and a starting graphics profile. Pure rules shared by
 * the game and tests.
 *
 * Tiers: 0 = low (older integrated graphics, phones, software rendering),
 * 1 = medium (Iris Xe, Radeon 680M, GTX 1050, MX450), 2 = high (GTX 1060,
 * RTX 3050, RX 6600, Apple M1), 3 = ultra (RTX 3060 and up, RX 6700 and up,
 * Apple M-series Pro/Max).
 */

export type GpuVendor = 'nvidia' | 'amd' | 'intel' | 'apple' | 'qualcomm' | 'arm' | 'software' | 'unknown';
export type GpuTier = 0 | 1 | 2 | 3;

export interface GpuInfo {
  /** A readable name ("NVIDIA GeForce RTX 3060 Laptop GPU"). */
  label: string;
  vendor: GpuVendor;
  tier: GpuTier;
  /** Shares memory with the processor (Intel/AMD integrated, phones). */
  integrated: boolean;
  /** No GPU at all: SwiftShader, llvmpipe, Microsoft Basic Render. */
  software: boolean;
  /** The name was recognised (false: an unknown card, tier is a guess). */
  known: boolean;
}

export const TIER_QUALITY = ['low', 'medium', 'high', 'ultra'] as const;
export type TierQuality = (typeof TIER_QUALITY)[number];

/** Strip driver noise from a renderer string: ANGLE wrappers, PCI ids, API names, ™ and ®. */
export function cleanGpuName(raw: string): string {
  let s = raw.trim();
  const angle = /^ANGLE \((.*)\)$/s.exec(s);
  if (angle) {
    const parts = angle[1].split(',').map((p) => p.trim());
    // "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002560) Direct3D11 vs_5_0 ps_5_0, D3D11)"
    s = parts.length >= 2 ? parts[1] : parts[0];
  }
  s = s.replace(/^ANGLE Metal Renderer:\s*/i, '');
  s = s.replace(/\(0x[0-9a-f]+\)/gi, ' ');
  s = s.replace(/\b(Direct3D\d*|D3D\d+|OpenGL( ES)?|Vulkan|Metal)\b.*$/i, '');
  s = s.replace(/\((TM|R)\)|™|®/gi, '');
  s = s.replace(/^Mesa\s+/i, '');
  s = s.replace(/\/PCIe.*$|\/SSE2.*$/i, '');
  s = s.replace(/,?\s*or similar$/i, '');
  // Trailing driver details in parentheses: "(radeonsi, navi22, LLVM …)", "(KBL GT2)".
  s = s.replace(/\s*\([^()]*\)\s*$/g, '');
  return s.replace(/\s+/g, ' ').trim() || raw.trim();
}

function nvidiaTier(n: string): { tier: GpuTier; integrated: boolean } {
  let m = /\brtx\s*a(\d{3,4})\b/.exec(n);
  if (m) return { tier: Number(m[1]) >= 4000 ? 3 : 2, integrated: false };
  m = /\brtx\s*(\d{4})\b/.exec(n);
  if (m) {
    const v = Number(m[1]), series = Math.floor(v / 100), model = v % 100;
    if (series === 20) return { tier: model >= 70 ? 3 : 2, integrated: false };
    return { tier: model >= 60 ? 3 : 2, integrated: false };
  }
  m = /\bgtx\s*(\d{3,4})\b/.exec(n);
  if (m) {
    const v = Number(m[1]);
    if (v >= 1600) return { tier: v >= 1660 ? 2 : 1, integrated: false };
    if (v >= 1000) return { tier: v >= 1060 ? 2 : v >= 1050 ? 1 : 0, integrated: false };
    if (v >= 900) return { tier: v >= 970 ? 2 : 1, integrated: false };
    return { tier: 0, integrated: false };
  }
  if (/\btitan\b/.test(n)) return { tier: /titan (rtx|v)\b/.test(n) ? 3 : 2, integrated: false };
  m = /\bmx\s*(\d{3})\b/.exec(n);
  if (m) return { tier: Number(m[1]) >= 450 ? 1 : 0, integrated: false };
  if (/\bgt\s*\d{3,4}\b/.test(n)) return { tier: 0, integrated: false };
  if (/quadro rtx/.test(n)) return { tier: 2, integrated: false };
  if (/quadro|\bt\d{3,4}\b/.test(n)) return { tier: 1, integrated: false };
  return { tier: 2, integrated: false };
}

function amdTier(n: string): { tier: GpuTier; integrated: boolean } {
  // Steam Deck (Van Gogh) and other console-class APUs.
  if (/custom gpu|vangogh/.test(n)) return { tier: 1, integrated: true };
  // Integrated RDNA 2/3: Radeon 660M–890M.
  let m = /radeon\s*(\d{3})m\b/.exec(n);
  if (m) return { tier: Number(m[1]) >= 680 ? 1 : 0, integrated: true };
  if (/rembrandt|phoenix|hawk ?point|strix|krackan/.test(n)) return { tier: 1, integrated: true };
  if (/\bvega\s*\d{1,2}\b(?!\s*\d)/.test(n) && !/rx vega/.test(n)) return { tier: 0, integrated: true };
  if (/renoir|cezanne|lucienne|barcelo|picasso|raven|raphael|mendocino|stoney/.test(n)) return { tier: 0, integrated: true };
  m = /\brx\s*(\d{3,4})\b/.exec(n);
  if (m) {
    const v = Number(m[1]);
    if (v >= 9000) return { tier: v % 1000 >= 70 ? 3 : 2, integrated: false };
    if (v >= 5000) {
      const cls = Math.floor((v % 1000) / 100);
      if (cls <= 5) return { tier: 1, integrated: false };
      if (cls === 6) return { tier: 2, integrated: false };
      return { tier: v < 6000 ? 2 : 3, integrated: false };
    }
    return { tier: v % 100 >= 70 ? 1 : 0, integrated: false };
  }
  if (/rx vega/.test(n)) return { tier: 2, integrated: false };
  if (/radeon pro/.test(n)) return { tier: 2, integrated: false };
  if (/\br[579]\b|\bhd \d{4}\b|firepro/.test(n)) return { tier: 0, integrated: false };
  // "AMD Radeon(TM) Graphics": a Ryzen APU that does not say which one.
  if (/radeon.*graphics/.test(n)) return { tier: 0, integrated: true };
  return { tier: 1, integrated: false };
}

function intelTier(n: string): { tier: GpuTier; integrated: boolean } {
  const m = /\barc\b.*?\b([ab])(\d{3})/.exec(n);
  if (m) return { tier: m[1] === 'a' && Number(m[2]) < 500 ? 1 : 2, integrated: false };
  if (/\barc\b/.test(n)) return { tier: 1, integrated: true };
  if (/iris\s*xe|\bxe graphics/.test(n)) return { tier: 1, integrated: true };
  return { tier: 0, integrated: true };
}

/** Classify a GPU from the renderer (and vendor) string. `mobile`: a phone or tablet. */
export function classifyGpu(renderer: string, vendor = '', hints: { mobile?: boolean } = {}): GpuInfo {
  const label = cleanGpuName(renderer || vendor || 'Unknown');
  const n = `${label} ${renderer} ${vendor}`.toLowerCase();
  const out = (v: GpuVendor, r: { tier: GpuTier; integrated: boolean }, known = true): GpuInfo => ({ label, vendor: v, tier: r.tier, integrated: r.integrated, software: false, known });
  if (/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/.test(n)) {
    const name = /swiftshader/.test(n) ? 'SwiftShader' : /llvmpipe|lavapipe|softpipe/.test(n) ? 'Mesa software' : label;
    return { label: `${name} (no graphics card)`, vendor: 'software', tier: 0, integrated: false, software: true, known: true };
  }
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b|tesla/.test(n)) return out('nvidia', nvidiaTier(n));
  if (/\bamd\b|radeon|\bati\b|vangogh/.test(n)) return out('amd', amdTier(n));
  if (/intel/.test(n)) return out('intel', intelTier(n));
  let m = /apple m(\d+)\s*(pro|max|ultra)?/.exec(n);
  if (m) return out('apple', { tier: m[2] ? 3 : 2, integrated: false });
  m = /apple a(\d+)/.exec(n);
  if (m) return out('apple', { tier: Number(m[1]) >= 17 ? 1 : 0, integrated: true });
  if (/apple/.test(n)) return out('apple', hints.mobile ? { tier: 0, integrated: true } : { tier: 2, integrated: false });
  m = /adreno.*?(\d{3})/.exec(n);
  if (m || /adreno|qualcomm/.test(n)) return out('qualcomm', { tier: m && Number(m[1]) >= 730 ? 1 : 0, integrated: true });
  if (/immortalis/.test(n)) return out('arm', { tier: 1, integrated: true });
  if (/mali|powervr|xclipse|maleoon|\barm\b/.test(n)) return out('arm', { tier: 0, integrated: true });
  return out('unknown', hints.mobile ? { tier: 0, integrated: true } : { tier: 2, integrated: false }, false);
}

/**
 * WebGPU adapter info, when the renderer string says nothing useful (some
 * browsers hide it): vendor and architecture, e.g. "nvidia" / "ampere".
 */
export function classifyAdapter(vendor: string, architecture: string): GpuInfo | null {
  const v = vendor.toLowerCase(), a = architecture.toLowerCase();
  const name = `${vendor} ${architecture}`.trim();
  const mk = (gv: GpuVendor, tier: GpuTier, integrated: boolean): GpuInfo => ({ label: name, vendor: gv, tier, integrated, software: false, known: true });
  if (v === 'nvidia') return mk('nvidia', /blackwell|ada|ampere|turing/.test(a) ? 3 : /pascal/.test(a) ? 2 : 1, false);
  if (v === 'amd') return mk('amd', /rdna-?[234]/.test(a) ? 2 : 1, false);
  if (v === 'intel') return mk('intel', /xe-hpg|xe2-hpg|alchemist|battlemage/.test(a) ? 2 : /gen-12|xe/.test(a) ? 1 : 0, !/hpg/.test(a));
  if (v === 'apple') return mk('apple', 2, false);
  if (v === 'qualcomm') return mk('qualcomm', 0, true);
  if (v === 'arm') return mk('arm', 0, true);
  return null;
}

/**
 * Older graphics that struggle even on Low (W5): software rendering, Intel
 * HD before the UHD/Iris generation, older Radeon APUs and Vega 3–8,
 * GeForce GT 7xx and older, and old phone GPUs. They start on Very low.
 */
export function isLegacyGpu(info: GpuInfo): boolean {
  if (info.software) return true;
  if (info.tier > 0) return false;
  const n = info.label.toLowerCase();
  if (info.vendor === 'intel') return /\bgma\b|series express|\bhd graphics (\d{4}|[1-5]\d{2})\b|\bhd graphics$/.test(n);
  if (info.vendor === 'amd') return /\br[2-7]\b|stoney|\bvega ?[3568]\b(?!\d)|\bhd \d{4}\b/.test(n);
  if (info.vendor === 'nvidia') return /\bgt ?[1-7]\d{2}\b|\bgeforce [89]\d{2,3}/.test(n);
  if (info.vendor === 'qualcomm') return !/adreno.*?([6-9]\d{2})/.test(n);
  return info.vendor === 'arm' && /mali-[gt][0-7]\d\b|powervr/.test(n);
}

/** Quality names a profile can start with (Very low is below the four tiers). */
export type ProfileQuality = 'verylow' | TierQuality;

/** The graphics settings a tier starts with. */
export interface GpuProfile {
  quality: ProfileQuality;
  renderScale: number;
  shadows: boolean;
  lightFx: boolean;
  crowdDensity: number;
  dynamicResolution: boolean;
  frameCap: number;
  sharpness: number;
}

/**
 * The starting profile for a card on a given screen. Big screens on mid
 * cards render the scene a little smaller and let the sharpening upscale do
 * the rest, instead of starting at a lower quality.
 */
export function gpuProfile(info: GpuInfo, screen: { width: number; height: number; dpr: number }): GpuProfile {
  const legacy = isLegacyGpu(info);
  const quality: ProfileQuality = legacy ? 'verylow' : TIER_QUALITY[info.tier];
  const caps: Record<ProfileQuality, number> = { verylow: 1, low: 1, medium: 1.25, high: 1.5, ultra: 2 };
  const px = screen.width * screen.height * Math.min(screen.dpr, caps[quality]) ** 2;
  let renderScale = 1;
  if (info.tier < 3 && px > 5_000_000) renderScale = 0.85;
  if (info.tier === 0 && px > 2_600_000) renderScale = 0.85;
  if (legacy) renderScale = Math.min(renderScale, px > 1_200_000 ? 0.8 : 0.9);
  if (info.software) renderScale = 0.75;
  return {
    quality,
    renderScale,
    shadows: !legacy,
    lightFx: info.tier >= 1,
    crowdDensity: [0.6, 0.8, 1, 1.2][info.tier],
    dynamicResolution: true,
    frameCap: info.software ? 30 : 0,
    sharpness: 0.6,
  };
}

/** A friendly vendor name for the settings screen. */
export const VENDOR_NAMES: Record<GpuVendor, string> = {
  nvidia: 'NVIDIA', amd: 'AMD', intel: 'Intel', apple: 'Apple', qualcomm: 'Qualcomm', arm: 'Arm', software: 'Software', unknown: 'Unknown',
};
