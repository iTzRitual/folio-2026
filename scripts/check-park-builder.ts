import assert from "node:assert/strict";
import { Box3, Mesh, Texture, Vector3 } from "three";
import { limit, original, positionHash, readPosition } from "@/app/park-builder/alamosa/pose";
import { editorState, initialState } from "@/app/park-builder/editorState";
import { disposeModel, pieceShape } from "@/app/park-builder/pieces";
import { PARK_BUILDER } from "@/config/parkBuilder";
import { decode, emptyPlan, encode, isDeck, makeItem, measure, palette } from "@/lib/skate/blueprint";

const paint = new Texture();
assert.deepEqual(readPosition(""), original);
assert.deepEqual(readPosition("#x=NaN&z=&r=Infinity"), original);
for (const pose of [original, { x: -18.35, z: 12.02, r: 12.4 }, { x: 0, z: -13.1, r: -179 }]) {
  assert.deepEqual(readPosition(positionHash(pose)), pose);
}
assert.deepEqual(limit({ x: -19.678, z: 12.333, r: 185 }), { x: -19.68, z: 12.33, r: -175 });
const items = palette.map((type, i) => makeItem(type, i + 1, 10.77 - i, -3.48 + i));
for (const item of items) {
  const shape = pieceShape(item, paint);
  const bounds = new Box3().setFromObject(shape);
  shape.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const attr = node.geometry.getAttribute("position");
    assert(attr.count > 2 && Array.from(attr.array).every(Number.isFinite));
  });
  const size = bounds.getSize(new Vector3());
  if (isDeck(item.type)) {
    assert.equal(item.basis, "desk");
    assert.equal(item.lift, 3);
    assert(Math.abs(bounds.max.y) < 1e-5);
    assert(Math.abs(bounds.min.y + item.height) < 1e-5);
  }
  if (item.type !== "note") {
    assert(Math.abs(size.x - item.width) < .02 && Math.abs(size.z - item.depth) < .02, item.type);
    assert(Math.abs(size.y - item.height) < .05, item.type);
  }
  disposeModel(shape);
}
paint.dispose();
assert.equal(measure("lift", 8.119, true), 8);
assert.equal(measure("z", -2.91, true), -3);
assert.equal(measure("rotation", 450), 90);
assert.throws(() => measure("width", NaN));
const plan = { ...emptyPlan, items, title: "Próba 01 · Kłodzko" };
const saved = encode(plan);
assert.deepEqual(decode(saved), plan);
assert.deepEqual(decode(encode({ ...plan, base: "slab" })).base, "slab");
for (const patch of [
  { type: "toString" }, { id: 2 }, { lift: 500 }, { rotation: null }, { x: "12" }, { width: -1 },
  { basis: "missing" }, { note: "x".repeat(PARK_BUILDER.noteLength + 1) },
]) assert.throws(() => decode(encode({ ...plan, items: [{ ...items[0], ...patch }, items[1]] } as typeof plan)));
assert.throws(() => decode("[]"));
assert.throws(() => decode(saved.slice(0, -1)));
assert.throws(() => decode(saved.replace("@1", "@0")));
assert.throws(() => decode(encode({ ...plan, items: Array.from({ length: 65 }, (_, i) => ({ ...items[0], id: i + 1 })) })));

let state = initialState();
state = editorState(state, { type: "add", item: makeItem("platform", 0, 12, 4) });
assert.equal(state.selected, 1);
const placed = state.edits.plan;
for (const lift of [6, 6.25, 8]) state = editorState(state, { type: "edit", update: { lift }, group: "lift" });
state = editorState(state, { type: "end" });
state = editorState(state, { type: "history", redo: false });
assert.equal(state.edits.plan, placed);
state = editorState(state, { type: "history", redo: true });
assert.equal(state.edits.plan.items[0].lift, 8);
state = editorState(state, { type: "duplicate" });
assert.equal(state.edits.plan.items[1].lift, 8);
assert.equal(state.selected, 2);
state = editorState(state, { type: "delete" });
state = editorState(state, { type: "reset" });
assert.equal(state.edits.plan, emptyPlan);
state = editorState(state, { type: "history", redo: false });
assert.equal(state.edits.plan.items.length, 1);
state = editorState(state, { type: "plan", update: decode(saved) });
assert.equal(encode(state.edits.plan), saved);
assert.equal(state.edits.future.length, 0);
console.log("PASS: floating deck anchors, sketch solids, JSON validation and grouped undo/redo.");
