import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { isLegacyGpu, classifyAdapter, classifyGpu, cleanGpuName, gpuProfile } from '../shared/gpuTier';
import { DYN_SCALE_FLOOR, INTERNAL_SCALE_FLOOR, internalScale, nextLighter, type GraphicsKnobs } from '../shared/lagguard';
import { MeshPool } from '../src/combat/Effects';
import { charLook, characterToon } from '../src/render/Materials';

// K1–K5: a sharp picture, settings that fit the graphics card, and no stalls from rebuilding things mid-fight.

describe('graphics card names (K2)', () => {
  it('strips ANGLE, PCI ids, API names and driver details', () => {
    expect(cleanGpuName('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002560) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 3060 Laptop GPU');
    expect(cleanGpuName('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Intel UHD Graphics 620');
    expect(cleanGpuName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)')).toBe('Apple M2 Pro');
    expect(cleanGpuName('Mesa Intel(R) Xe Graphics (TGL GT2)')).toBe('Intel Xe Graphics');
    expect(cleanGpuName('AMD Radeon RX 6700 XT (radeonsi, navi22, LLVM 15.0.7, DRM 3.49, 6.1.0)')).toBe('AMD Radeon RX 6700 XT');
    expect(cleanGpuName('NVIDIA GeForce GTX 1060 6GB/PCIe/SSE2')).toBe('NVIDIA GeForce GTX 1060 6GB');
    expect(cleanGpuName('NVIDIA GeForce GTX 980, or similar')).toBe('NVIDIA GeForce GTX 980');
  });
});

describe('graphics card tiers (K2)', () => {
  const cases: [string, string, number][] = [
    // Integrated laptop graphics.
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'intel', 0],
    ['ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'intel', 0],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'intel', 1],
    ['ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'intel', 1],
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'intel', 2],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd', 0],
    ['ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics (0x000015DD) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd', 0],
    ['ANGLE (AMD, AMD Radeon 780M (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd', 1],
    ['AMD Custom GPU 0405 (radeonsi, vangogh, LLVM 15.0.7, DRM 3.54, 6.1.52-valve9-1-neptune-61)', 'amd', 1],
    // NVIDIA, old to new.
    ['ANGLE (NVIDIA, NVIDIA GeForce GT 730 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 0],
    ['ANGLE (NVIDIA, NVIDIA GeForce MX250 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 0],
    ['ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 1],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 1],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 1],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 2],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 2],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 2],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 2],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002560) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 3],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'nvidia', 3],
    ['NVIDIA GeForce RTX 5070/PCIe/SSE2', 'nvidia', 3],
    // AMD discrete.
    ['ANGLE (AMD, Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd', 1],
    ['ANGLE (AMD, AMD Radeon RX 6500 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd', 1],
    ['ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd', 2],
    ['AMD Radeon RX 6700 XT (radeonsi, navi22, LLVM 15.0.7)', 'amd', 3],
    ['ANGLE (AMD, AMD Radeon RX 7900 XTX Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd', 3],
    ['ANGLE (AMD, AMD Radeon RX 9070 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'amd', 3],
    // Apple and phones.
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'apple', 2],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)', 'apple', 3],
    ['Adreno (TM) 650', 'qualcomm', 0],
    ['Adreno (TM) 740', 'qualcomm', 1],
    ['Mali-G78 MP14', 'arm', 0],
  ];

  it.each(cases)('%s', (renderer, vendor, tier) => {
    const g = classifyGpu(renderer);
    expect(g.vendor).toBe(vendor);
    expect(g.tier).toBe(tier);
    expect(g.known).toBe(true);
  });

  it('spots software rendering, and guesses high for a card it does not know', () => {
    const sw = classifyGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)');
    expect(sw.software).toBe(true);
    expect(sw.tier).toBe(0);
    expect(classifyGpu('llvmpipe (LLVM 15.0.7, 256 bits)').software).toBe(true);
    const odd = classifyGpu('Moore Threads MTT S80');
    expect(odd.known).toBe(false);
    expect(odd.tier).toBe(2);
    expect(classifyGpu('Apple GPU', '', { mobile: true }).tier).toBe(0);
  });

  it('falls back on WebGPU adapter info', () => {
    expect(classifyAdapter('nvidia', 'ampere')?.tier).toBe(3);
    expect(classifyAdapter('intel', 'gen-12lp')?.tier).toBe(1);
    expect(classifyAdapter('intel', 'gen-9')?.tier).toBe(0);
    expect(classifyAdapter('amd', 'rdna-2')?.tier).toBe(2);
    expect(classifyAdapter('', '')).toBeNull();
  });
});

describe('starting profile (K2)', () => {
  const laptop = { width: 1366, height: 768, dpr: 1 };
  it('follows the tier: low for old integrated graphics, ultra for an RTX 3060', () => {
    expect(gpuProfile(classifyGpu('Intel(R) UHD Graphics 620'), laptop)).toMatchObject({ quality: 'low', renderScale: 1, lightFx: false, shadows: true });
    expect(gpuProfile(classifyGpu('Intel(R) Iris(R) Xe Graphics'), laptop)).toMatchObject({ quality: 'medium', renderScale: 1, lightFx: true });
    expect(gpuProfile(classifyGpu('NVIDIA GeForce RTX 3060 Laptop GPU'), laptop).quality).toBe('ultra');
  });

  it('renders a little smaller on a big screen rather than dropping quality, and keeps software rendering light', () => {
    const fourK = { width: 2560, height: 1440, dpr: 1.5 };
    expect(gpuProfile(classifyGpu('NVIDIA GeForce GTX 1060'), fourK)).toMatchObject({ quality: 'high', renderScale: 0.85 });
    expect(gpuProfile(classifyGpu('NVIDIA GeForce RTX 4080'), fourK).renderScale).toBe(1);
    expect(gpuProfile(classifyGpu('SwiftShader'), laptop)).toMatchObject({ quality: 'verylow', renderScale: 0.75, shadows: false, frameCap: 30 });
  });

  it('starts old graphics on Very low and keeps common laptop chips on Low (W5)', () => {
    const laptop = { width: 1920, height: 1080, dpr: 1 };
    for (const old of ['Intel(R) HD Graphics 4000', 'Intel(R) HD Graphics 520', 'AMD Radeon(TM) Vega 8 Graphics', 'AMD Radeon R5 Graphics', 'NVIDIA GeForce GT 730', 'Mali-G52', 'Adreno (TM) 506']) {
      expect(isLegacyGpu(classifyGpu(old)), old).toBe(true);
      expect(gpuProfile(classifyGpu(old), laptop), old).toMatchObject({ quality: 'verylow', shadows: false });
    }
    for (const fine of ['Intel(R) UHD Graphics 620', 'Intel(R) HD Graphics 620', 'NVIDIA GeForce GTX 750 Ti', 'Adreno (TM) 650', 'AMD Radeon(TM) Graphics', 'NVIDIA GeForce RTX 3060']) {
      expect(isLegacyGpu(classifyGpu(fine)), fine).toBe(false);
    }
  });
});

describe('a sharp picture (K1)', () => {
  it('never lets dynamic resolution and render scale stack into a blur', () => {
    // The laptop that reported the blur: render scale 0.6 from the old lag guard × 0.6 dynamic resolution.
    expect(internalScale(0.8, 0.8)).toBeCloseTo(INTERNAL_SCALE_FLOOR);
    expect(internalScale(0.6, 0.6)).toBeCloseTo(0.6);
    expect(internalScale(1, DYN_SCALE_FLOOR)).toBeCloseTo(0.85);
    expect(internalScale(1, 1)).toBe(1);
    // A player who asks for less, or for supersampling, gets it.
    expect(internalScale(0.5, 1)).toBe(0.5);
    expect(internalScale(1.5, 1)).toBe(1.5);
  });

  it('the lag guard lowers resolution last, and not below 0.9', () => {
    let k: GraphicsKnobs = { quality: 'low', renderScale: 1, shadows: true, crowdDensity: 1, weather: true };
    const order: string[] = [];
    for (let step = nextLighter(k); step; step = nextLighter(k)) {
      order.push(step.label);
      k = { ...k, ...step.patch };
    }
    expect(order.slice(0, 3)).toEqual(['City crowds thinned', 'Shadows turned off', 'Weather effects turned off']);
    expect(k.renderScale).toBe(0.9);
  });
});

describe('pools (K5)', () => {
  it('reuses effect meshes instead of building a material per hit', () => {
    let made = 0;
    const pool = new MeshPool(() => {
      made++;
      return new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
    });
    const group = new THREE.Group();
    for (let round = 0; round < 5; round++) {
      const live = Array.from({ length: 10 }, () => {
        const m = pool.take();
        group.add(m);
        return m;
      });
      for (const m of live) pool.give(m);
    }
    expect(made).toBe(10);
    expect(pool.made).toBe(10);
    expect(pool.idle).toBe(10);
    expect(group.children).toHaveLength(0);
  });

  it('characters share one rim-lit shader per surface (K4, R3)', () => {
    const a = characterToon(0xff0000), b = characterToon(0x00ff00);
    expect(a.customProgramCacheKey()).toBe('char-rim-0');
    expect(b.customProgramCacheKey()).toBe(a.customProgramCacheKey());
    // Skin, hair, cloth and metal each have their own shader (five at most for every character in the game).
    const keys = new Set((['plain', 'skin', 'hair', 'cloth', 'metal'] as const).map((surface) => characterToon(0x808080, { surface }).customProgramCacheKey()));
    expect(keys.size).toBe(5);
    expect(characterToon(0x123456, { surface: 'skin' }).customProgramCacheKey()).toBe(characterToon(0x654321, { surface: 'skin' }).customProgramCacheKey());
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: 'void main() {\n#include <opaque_fragment>\n}', vertexShader: '' };
    characterToon(0x808080, { surface: 'skin' }).onBeforeCompile(shader as never, null as never);
    expect(shader.fragmentShader).toContain('uniform float uRim');
    expect(shader.fragmentShader).toContain('#define CHAR_SURFACE 1');
    expect(shader.fragmentShader).toContain('(1.0 - uCharLook)');
    expect(shader.uniforms.uRim).toBeDefined();
    expect(shader.uniforms.uCharLook).toBe(charLook);
  });
});
