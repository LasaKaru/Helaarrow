#!/usr/bin/env node
// Meshopt-compress the game's models (EXT_meshopt_compression; the game's loader carries the decoder,
// src/core/gltf.ts). Run after adding or replacing a model in public/models:
//
//   node scripts/compress-models.mjs                 every .glb in public/models (already-compressed ones are skipped)
//   node scripts/compress-models.mjs a.glb b.glb     just these
//
// Nothing moves: positions stay exact 32-bit floats (no quantization offset or scale lands on nodes or
// bind matrices, so the build code that measures bodies against their bones reads the same numbers).
// Normals use the 8-bit octahedral filter; uvs, joints, weights and colours are quantized; vertices are
// reordered for the compressor. No nodes are pruned (empty end bones and sockets are looked up by name).
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const dir = new URL('../public/models/', import.meta.url).pathname;
const files = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => join(dir, f));
const QUANTIZED = /^(TEXCOORD|JOINTS|WEIGHTS|COLOR)(_\d+)?$/;
let before = 0, after = 0;
for (const file of files) {
  const doc = await io.read(file);
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === EXTMeshoptCompression.EXTENSION_NAME)) {
    console.log(`${file}: already compressed`);
    continue;
  }
  const size = statSync(file).size;
  await doc.transform(
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: QUANTIZED, patternTargets: QUANTIZED, quantizeTexcoord: 14, quantizeWeight: 10 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(file, doc);
  const now = statSync(file).size;
  before += size;
  after += now;
  console.log(`${file}: ${(size / 1e6).toFixed(2)} MB -> ${(now / 1e6).toFixed(2)} MB`);
}
if (before) console.log(`total ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
