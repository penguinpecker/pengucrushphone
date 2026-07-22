// One-off asset optimizer: the tile/booster GLB models ship at ~100–200k
// triangles EACH (way over-tessellated for small mobile match-3 pieces), which
// pushed ~17.6M triangles per frame and was the real gameplay-lag cause. This
// simplifies them with meshoptimizer down to a few % of their triangles and
// writes them back uncompressed (GLTFLoader reads both; the Draco decoder is
// still bundled for the un-touched HUD panels).
//
// Run: node scripts/decimate-glb.mjs [ratio]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, simplify, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RATIO = Number(process.argv[2] || 0.05); // keep ~5% of triangles
const ERROR = 0.014;                           // max simplification error

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });
await MeshoptSimplifier.ready;

const walk = (dir, out = []) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (f.endsWith('.glb')) out.push(p);
  }
  return out;
};
const files = ['public/assets/tiles', 'public/assets/boosters'].flatMap((r) => walk(r));

const tris = (doc) => {
  let n = 0;
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) {
      const i = p.getIndices();
      n += (i ? i.getCount() : p.getAttribute('POSITION')?.getCount() || 0) / 3;
    }
  return Math.round(n);
};

let before = 0, after = 0;
for (const file of files) {
  const doc = await io.read(file);
  const b = tris(doc);
  await doc.transform(
    dedup(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: ERROR }),
    prune(),
  );
  const a = tris(doc);
  before += b; after += a;
  await io.write(file, doc);
  console.log(`${file.replace(/\\/g, '/').replace('public/assets/', '')}: ${b.toLocaleString()} → ${a.toLocaleString()} tris (${(a / b * 100).toFixed(1)}%)`);
}
console.log(`\nTOTAL per-model: ${before.toLocaleString()} → ${after.toLocaleString()} tris  (${(after / before * 100).toFixed(1)}%)`);
