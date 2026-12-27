import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dequantize, dedup, draco, prune, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import draco3d from "draco3dgltf";
import sharp from "sharp";

const [input, output, yaw = "-90", triangles = "120000"] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: node scripts/build_emblem_glb.mjs <in.glb> <out.glb> [yaw] [triangles]");
  process.exit(1);
}

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "draco3d.decoder": await draco3d.createDecoderModule(),
  "draco3d.encoder": await draco3d.createEncoderModule(),
});
const doc = await io.read(input);
const count = () =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((sum, p) => sum + p.getIndices().getCount() / 3, 0);

console.log("input triangles", count());
await doc.transform(dequantize(), dedup(), weld());
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Number(triangles) / count(), error: 0.01 }));
console.log("simplified triangles", count());

const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
const half = (Number(yaw) * Math.PI) / 360;
const turn = doc.createNode("face-camera").setRotation([0, Math.sin(half), 0, Math.cos(half)]);
for (const child of scene.listChildren()) {
  scene.removeChild(child);
  turn.addChild(child);
}
scene.addChild(turn);

const webp = (slots, size, quality) =>
  textureCompress({ encoder: sharp, targetFormat: "webp", slots, resize: [size, size], quality });
await doc.transform(
  webp(/^baseColorTexture$/, 2048, 82),
  webp(/^normalTexture$/, 2048, 86),
  webp(/^metallicRoughnessTexture$/, 1024, 80),
  prune(),
  draco({ method: "edgebreaker", quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 })
);
console.log("triangles", count());
await io.write(output, doc);
