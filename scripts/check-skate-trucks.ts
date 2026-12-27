import assert from "node:assert/strict";
import { Box3, Group, Mesh, Vector3 } from "three";
import { createTruckRig } from "@/components/Skate/TruckRig";
import { SKATE } from "@/config/skate";
import { SkateGame } from "@/lib/skate/game";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { boardModel, matrix } from "./skate-mesh";

const body = new Group();
const model = boardModel.clone();
body.add(model);
const original = boardModel.getObjectByName("Truck_Nose_Metal");
const mounting = model.getObjectByName("Truck_Nose_Metal");
assert(original instanceof Mesh && mounting instanceof Mesh);
const source = original.geometry;
const rig = createTruckRig(model);
assert(rig);
assert.notEqual(mounting.geometry, source);
const hanger = model.getObjectByName("Truck_Nose_Metal_Hanger");
assert(hanger instanceof Mesh);
assert.equal(hanger.geometry.index.count + mounting.geometry.index.count, source.index.count);

for (const direction of [-1, 1]) {
  const game = new SkateGame(false, () => {});
  const { board, input } = game;
  const update = (ticks: number) => {
    for (let i = 0; i < ticks; i++) game.update(SKATE.ride.tick);
  };
  input.set("up", true);
  update(55);
  input.set(direction === 1 ? "right" : "left", true);
  update(35);
  assert(board.steer * direction > .1 && Math.abs(board.steer) <= SKATE.ride.trucks.maxSteer);
  assert(Math.abs(board.roll) < 1e-6);
  rig.turn(board.steer);
  matrix(board.support).decompose(body.position, body.quaternion, body.scale);
  body.updateMatrixWorld(true);
  for (const end of [0, 1]) {
    const centers = [-1, 1].map(side => {
      const wheel = model.getObjectByName(`Wheel_${end}_${side}`)!;
      const box = new Box3().setFromObject(wheel, true);
      assert(Math.abs(box.min.y) < 1e-6, "Each tread stays on the floor while carving");
      return body.worldToLocal(box.getCenter(new Vector3()));
    }).sort((a, b) => a.z - b.z);
    const axle = centers[1].sub(centers[0]);
    assert(Math.abs(axle.length() - 2 * BOARD_SHAPE.track) < 1e-6);
    const angle = Math.atan2(-axle.x, axle.z);
    assert(Math.abs(angle - (end ? 1 : -1) * board.steer) < .00001);
  }
  input.flick("ollie");
  update(4);
  assert.equal(board.mode, "air");
  assert.equal(Math.abs(board.steer), 0);
}
rig.dispose();
assert.equal(mounting.geometry, source);
assert.equal(original.geometry, source);
assert.equal(model.getObjectByName("Truck_Nose")!.children.length, 6);
assert(!model.getObjectByName("Truck_Nose_Metal_Hanger"));
console.log("PASS: opposing hanger angles, level wheel contact, airborne release and intact wall skateboard.");
