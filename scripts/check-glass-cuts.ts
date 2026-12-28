import assert from "node:assert/strict";
import { SphereGeometry, Vector3, type BufferGeometry } from "three";
import { cutGlass } from "@/components/FolioStudies/Passage/cut";
import { PASSAGE } from "@/config/studyPassage";

function surfaceArea(mesh: BufferGeometry) {
  const { position, facet, pivot } = mesh.attributes;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let total = 0;
  const indices = mesh.getIndex()!.array;
  for (let i = 0; i < indices.length; i += 3) {
    const first = indices[i];
    const second = indices[i + 1];
    const third = indices[i + 2];
    if (facet) {
      for (const index of [second, third]) {
        assert.equal(facet.getZ(index), facet.getZ(first));
        assert.equal(facet.getX(index), facet.getX(first));
        assert.equal(pivot.getX(index), pivot.getX(first));
        assert.equal(pivot.getY(index), pivot.getY(first));
        assert.equal(pivot.getZ(index), pivot.getZ(first));
      }
      if (facet.getX(first) !== 0) continue;
    }
    a.fromBufferAttribute(position, first);
    b.fromBufferAttribute(position, second).sub(a);
    c.fromBufferAttribute(position, third).sub(a);
    total += b.cross(c).length() * .5;
  }
  return total;
}

export function verifyGlassCuts() {
  const source = new SphereGeometry(1, 49, 31);
  const original = source.attributes.position.array.slice();
  const area = surfaceArea(source);
  for (const settings of Object.values(PASSAGE.pieces)) {
    const mesh = cutGlass(source, 2, settings);
    const copy = cutGlass(source, 2, settings);
    for (const [key, values] of Object.entries(mesh.attributes)) {
      assert.equal(values.count, mesh.attributes.position.count);
      assert(values.array.every(Number.isFinite));
      assert.deepEqual(values.array, copy.attributes[key].array);
    }
    assert.deepEqual(mesh.index!.array, copy.index!.array);
    const { facet, pivot } = mesh.attributes;
    const pieces = new Set<number>();
    const sides = new Set<number>();
    for (let i = 0; i < facet.count; i++) {
      pieces.add(facet.getZ(i));
      if (facet.getX(i) === 1) sides.add(facet.getZ(i));
      assert(pivot.getW(i) > 0);
    }
    assert.equal(pieces.size, settings.count);
    assert.deepEqual(sides, pieces);
    assert(Math.abs(surfaceArea(mesh) - area) < .00001);
    assert.deepEqual(source.attributes.position.array, original);
    mesh.dispose();
    copy.dispose();
  }
  source.dispose();
  console.log("PASS: glass fragments preserve the surface, cut walls, shared pivots and deterministic flight seeds.");
}
