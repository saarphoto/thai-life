// for phones on a weak connection: drop the metal/roughness and normal maps (flat roughness instead), keep only the colour texture
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
const [,, inp, out] = process.argv;
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setMetallicFactor(0); m.setRoughnessFactor(0.75); }
for (const t of doc.getRoot().listTextures()) if (!t.listParents().some((p) => p !== doc.getRoot())) t.dispose();
let tris = 0; for (const me of doc.getRoot().listMeshes()) for (const p of me.listPrimitives()) { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
console.log('TRIS', Math.round(tris));
await io.write(out, doc);
