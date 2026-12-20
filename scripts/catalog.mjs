import fs from "node:fs";
import assert from "node:assert/strict";
const entries = [];
assert.deepEqual(fs.readdirSync("public"), ["models"]);

const folder = "public/models";
for (const id of fs.readdirSync(folder).sort()) {
  if (id.startsWith(".")) continue;
  const dir = folder + "/" + id;
  assert(/^[a-z0-9-]+$/.test(id) && !fs.lstatSync(dir).isSymbolicLink());
  for (const file of fs.readdirSync(dir))
    assert(fs.lstatSync(dir + "/" + file).isFile());
  const meta = JSON.parse(fs.readFileSync(dir + "/model.json"));
  assert.deepEqual(Object.keys(meta).sort(), [
    "category",
    "color",
    "description",
    "front",
    "name",
  ]);
  const b = fs.readFileSync(dir + "/model.glb");
  assert(b.readUInt32LE(0) === 0x46546c67 && b.readUInt32LE(8) === b.length);
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  assert(
    g.asset.copyright?.includes("Dymytrii Tretiakov") &&
      g.asset.copyright.includes("CC BY-NC 4.0"),
  );
  assert(!/(file:|\/Users\/|[A-Z]:\\\\)/i.test(JSON.stringify(g)));
  assert(![...(g.images ?? []), ...g.buffers].some((x) => x.uri));
  const tris = [];
  for (const n of g.nodes.filter((n) => n.mesh !== undefined)) {
    const lod = Number(n.name.match(/_LOD(\d+)$/)?.[1]);
    assert(Number.isInteger(lod) && lod < 10, n.name);
    for (const p of g.meshes[n.mesh].primitives) {
      assert((p.mode ?? 4) === 4);
      tris[lod] =
        (tris[lod] || 0) +
        g.accessors[p.indices ?? p.attributes.POSITION].count / 3;
    }
  }
  assert(
    tris.length &&
      Array.from(tris).every(
        (x, i) => x > 0 && Number.isInteger(x) && (!i || tris[i - 1] > x),
      ),
  );
  const clips = (g.animations ?? []).map((a) => a.name);
  assert(clips.every(Boolean) && new Set(clips).size === clips.length);
  const bones = new Set(g.skins?.flatMap((s) => s.joints)).size;
  assert(
    meta.name &&
      meta.description &&
      meta.category &&
      Number.isFinite(meta.front),
  );
  if (!process.argv.includes("--preview")) {
    assert.deepEqual(
      fs.readdirSync(dir).sort(),
      ["model.glb", "model.json", "preview.webp", id + ".zip"].sort(),
    );
    assert(
      fs.readFileSync(dir + "/preview.webp").toString("ascii", 8, 12) ===
        "WEBP",
    );
  }
  entries.push({ ...meta, id, tris, bones, clips, bytes: b.length });
  console.log(id, tris, bones, clips.length);
}
assert(entries.length);
fs.writeFileSync("src/catalog.json", JSON.stringify(entries));
