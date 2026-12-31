import assert from "node:assert/strict";
import { Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from "three";
import { klodzkoGeometry } from "@/components/Skate/KlodzkoGeometry";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { SkateCamera } from "@/lib/skate/camera";
import { contains, rampHeight } from "@/lib/skate/course";
import { SkateGame, type SkateEvent } from "@/lib/skate/game";
import { BoardHull } from "@/lib/skate/hull";
import { gallery, H, megaLip, pipe, pipeTrim, X, Z } from "@/lib/skate/klodzkoPlan";
import { createPark } from "@/lib/skate/park";
import { supportPose } from "@/lib/skate/support";

const { gallery: spec, mega, halfpipe } = KLODZKO;
const { tick } = SKATE.ride;
const events: SkateEvent[] = [];
const game = new SkateGame(false, event => events.push(event));
const { park, board, input } = game;
const lip = H(spec.height + spec.rise);
const face = park.ramps.find(r => r.kind === "quarter" && r.left === X(mega.left))!;
const [top, extension, next] = face.profile;
const near = (a: number, b: number, epsilon = 1e-6) => assert(Math.abs(a - b) < epsilon, `${a} vs ${b}`);
near(top[0], megaLip);
near(top[1], lip);
near((top[0] - extension[0]) / (top[1] - extension[1]), (extension[0] - next[0]) / (extension[1] - next[1]));
near(face.profile.at(-1)![0], Z(mega.foot));
near(park.groundHeight(gallery.right - .0001, megaLip), lip);
near(park.groundHeight(gallery.right + .0001, megaLip), lip);
near(park.groundHeight(X(20), Z(-6)), gallery.top);
near(park.groundHeight(X(24), Z(-11), gallery.bottom), H(halfpipe.floor));
near(park.groundHeight(X(24), Z(-6), gallery.bottom), 0);
near(park.groundHeight(X(pipe.east), Z(-11), gallery.bottom), H(halfpipe.height));
for (const setup of [park, createPark(true), createPark(true, 1)]) {
  for (const piece of setup.solids) {
    if (piece.name === "WallSkateboard") assert(piece.top < gallery.bottom);
    if (!piece.name.endsWith("Artwork")) continue;
    assert(piece.top < gallery.bottom || piece.bottom > lip);
    if (piece.name === "RonaldoArtwork") {
      const { ARTWORK_RONALDO_POSITION, ARTWORK_RONALDO_SIZE } = CONFIG.workstation;
      const position = setup.portrait ? CONFIG.mobile.DESK.RONALDO_FRAME : ARTWORK_RONALDO_POSITION;
      near(piece.bottom, position.y - ARTWORK_RONALDO_SIZE.y / 2);
      near(piece.front, position.z + .012);
      assert(piece.bottom > pipeTrim.height);
    }
    for (const ramp of setup.ramps) {
      if (ramp.base[0] || ramp.left >= piece.right || ramp.right <= piece.left || ramp.front <= piece.back) continue;
      assert(ramp.back > piece.front || ramp.profile.every(([, y]) => y + SKATE.ride.clearance < piece.bottom));
    }
  }
}

const model = klodzkoGeometry(park);
const frame = park.solids.find(s => s.name === "RonaldoArtwork")!;
near(frame.x, CONFIG.workstation.ARTWORK_RONALDO_POSITION.x);
for (const stage of [model.stages[1], model.stages.at(-1)!]) {
  const vertices = stage.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getX(i) < frame.left || vertices.getX(i) > frame.right) continue;
    assert(vertices.getZ(i) > frame.front, "The concrete and coping must drop in front of the frame");
  }
}
const mesh = new Mesh(model.gallery, new MeshBasicMaterial());
const upper = new Mesh(model.rooftop, mesh.material);
const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
for (let x = gallery.left + .002; x < gallery.right; x += .061) {
  for (let z = megaLip + .003; z < gallery.front; z += .047) {
    ray.ray.origin.set(x, lip + .2, z);
    const hits = ray.intersectObject(mesh, false);
    assert.equal(hits.length, 1);
    const height = park.groundHeight(x, z);
    const above = ray.intersectObject(upper, false);
    if (height > hits[0].point.y + 1e-6) assert(above.some(hit => Math.abs(hit.point.y - height) < 1e-6));
    else near(hits[0].point.y, height);
  }
}
ray.ray.origin.set(X(24), H(7), Z(-7));
ray.ray.direction.set(0, 1, 0);
near(ray.intersectObject(mesh, false)[0].point.y, gallery.bottom);
mesh.material.dispose();
for (const geometry of [model.base, ...model.stages, model.gallery, model.rooftop]) geometry.dispose();

const lens = new PerspectiveCamera(55, 4 / 3, SKATE.camera.clip, 100);
const point = new Vector3();
function checkView(camera: SkateCamera) {
  const { chase } = camera.update(board, tick);
  lens.position.copy(chase.position);
  lens.lookAt(chase.target);
  lens.fov = chase.fov;
  lens.updateProjectionMatrix();
  lens.updateMatrixWorld();
  point.copy(board.support).project(lens);
  assert(Math.abs(point.x) < .88 && Math.abs(point.y) < .88 && Math.abs(point.z) < 1);
}

function transfer(turnTicks: number, stick: boolean) {
  game.reset();
  input.clear();
  events.length = 0;
  let pad = 0, contact = false, landed = false, dropped = false;
  const camera = new SkateCamera(park);
  for (let i = 0; i < 1550; i++) {
    const turn = i >= 690 && i < 690 + turnTicks;
    const drive = !turn;
    input.set("crouch", i < 690);
    if (stick) input.stick(turn ? -1 : 0, drive ? -1 : 0);
    else {
      input.set("up", drive);
      input.set("left", turn);
    }
    game.update(tick);
    if (board.nitro && !pad) pad = i;
    assert(board.mode !== "bail" && board.mode !== "fall");
    if (board.y >= gallery.top && contains(gallery, board.x, board.z) && board.mode !== "air") {
      contact = true;
      landed ||= Math.abs(board.y - gallery.top) < 1e-6;
    }
    if (landed && board.z > gallery.front && board.y < gallery.bottom) dropped = true;
    if (pad) checkView(camera);
  }
  assert(pad && contact && landed, `Transfer at ${turnTicks}, stick ${stick}`);
  if (turnTicks === 122) assert(dropped);
  else {
    assert.equal(board.ground, park.vinyl.top);
    assert.equal(board.speed, 0);
    assert.equal(events.filter(e => e.type === "trick" && e.name === "Needle Drop").length, 1);
  }
  assert.equal(events.filter(e => e.type === "trick" && e.name === "Gallery Transfer").length, 1);
  assert(!events.some(e => e.type === "trick" && e.name === "Ceiling Tap"));
  assert(!events.some(e => e.type === "pop" || e.type === "bail"));
}
for (const ticks of [122, 126, 132]) transfer(ticks, false);
transfer(126, true);

const hull = new BoardHull();
const underDeck = new SkateCamera(park);
game.reset();
input.clear();
events.length = 0;
const floor = H(halfpipe.floor);
const speed = SKATE.ride.halfpipe.limit;
Object.assign(board, { x: X(24), z: Z(-11), ground: floor, y: floor, vx: speed, speed });
supportPose(park, board, 0, 0, 0, undefined, board.support);
let touched = false, clear = false;
for (let i = 0; i < 235; i++) {
  input.set("crouch", i < 23);
  if (!touched && board.mode === "ride" && board.y > H(3.2)) input.flick("kickflip");
  game.update(tick);
  checkView(underDeck);
  hull.update(board.support, board.steer);
  const high = board.support.y + hull.high;
  assert(high < gallery.bottom + .0001 && board.y < gallery.bottom);
  touched ||= high > gallery.bottom - .001;
  if (touched && board.mode === "ride") clear = true;
  for (const ramp of park.ramps) {
    if (!ramp.base[0] || !contains(ramp, board.x, board.z)) continue;
    assert(board.ground < rampHeight(ramp, board.x, board.z));
  }
}
assert(touched && clear);
assert(!events.some(e => e.type === "bail"));
console.log("PASS: raised deck, artwork clearance, tangent extension, nitro transfers and underside collisions.");
