import assert from "node:assert/strict";
import {
  Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Ray, Raycaster, Scene, ShaderLib, Vector3, Vector4,
  type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from "three";
import { klodzkoGeometry } from "@/components/Skate/KlodzkoGeometry";
import { deckSightline } from "@/components/Skate/Sightline";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { bowlStart } from "@/lib/skate/bowl";
import { SkateGame } from "@/lib/skate/game";
import { createDeskCamera } from "@/lib/skate/overview";
import { BOARD_LENGTH, createPark } from "@/lib/skate/park";

const park = createPark(false);
const scene = new Scene(), root = new Group(), parkGroup = new Group(), deck = new Group();
const model = klodzkoGeometry(park);
const material = new MeshStandardMaterial();
const stages = model.stages.map(geometry => new Mesh(geometry, material));
scene.add(root);
root.position.set(.19, -.58, 1);
root.scale.setScalar(.76);
root.rotation.y = .3;
root.add(parkGroup, deck);
deck.name = "FingerboardDeck";
parkGroup.add(...stages);
scene.updateMatrixWorld();
const view = new PerspectiveCamera(50, 16 / 9, .01, 100);
const renderer = {} as WebGLRenderer;

function setup(game: SkateGame) {
  const { board } = game;
  const rig = createDeskCamera();
  const hook = deckSightline(board, view);
  const shader = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms;
  hook.onBeforeCompile(shader, renderer);
  assert.doesNotMatch(shader.fragmentShader, /discard|gl_FragDepth|gl_FragCoord/);
  assert.equal(shader.vertexShader, ShaderLib.standard.vertexShader);
  assert(shader.fragmentShader.includes("#include <opaque_fragment>"));
  assert(shader.fragmentShader.includes("gap > deckCenter.w"));
  const center: Vector4 = shader.uniforms.deckCenter.value;
  const axis: Vector3 = shader.uniforms.deckAxis.value;
  function draw(camera = view) {
    hook.onBeforeRender(renderer, scene, camera, stages[0].geometry, stages[0], parkGroup);
    return center.w;
  }
  function frame(reduced = false) {
    rig.update(board, 1 / 60);
    rig.frame(view, root.matrixWorld, 1, 0, reduced);
    view.updateMatrixWorld();
    const p = board.support;
    deck.position.copy(p);
    deck.rotation.set(p.roll, p.yaw, p.pitch, "YZX");
    deck.updateMatrixWorld();
    assert(draw() > 0);
    const position = deck.getWorldPosition(new Vector3()).applyMatrix4(view.matrixWorldInverse).negate();
    assert(position.distanceTo(new Vector3(center.x, center.y, center.z)) < 1e-8);
    const nose = deck.localToWorld(new Vector3(BOARD_SHAPE.front, 0, 0)).applyMatrix4(view.matrixWorldInverse);
    assert(nose.add(position).distanceTo(axis) < 1e-8);
  }
  function marked(point: Vector3) {
    const fragment = point.clone().applyMatrix4(view.matrixWorldInverse).negate();
    const ray = new Ray(new Vector3(), fragment.clone().normalize());
    const segment = new Vector3(center.x, center.y, center.z);
    const closest = new Vector3();
    const distance = ray.distanceSqToSegment(segment.clone().sub(axis), segment.add(axis), closest);
    return closest.length() - fragment.length() > center.w && distance < (.88 * center.w) ** 2;
  }
  return { frame, draw, marked };
}

const flat = new SkateGame(park, () => {});
const { frame, draw, marked } = setup(flat);
const p = flat.board.support;
const point = new Vector3();
for (const aspect of [16 / 9, 390 / 844]) {
  view.aspect = aspect;
  view.fov = aspect > 1 ? 50 : 75;
  view.updateProjectionMatrix();
  for (const reduced of [false, true]) {
    for (const yaw of [0, Math.PI / 3, Math.PI / 2]) {
      p.yaw = yaw;
      frame(reduced);
      for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
        point.set(p.x + i * BOARD_LENGTH / 8, flat.board.ground, p.z + j * BOARD_LENGTH / 8);
        assert(!marked(root.localToWorld(point)), "Supporting ground, including the foreground, stays intact");
      }
      const aim = deck.getWorldPosition(point);
      assert(!marked(aim), "The deck cannot mark itself");
      assert(marked(aim.lerp(view.position, .25)), "An opaque wall in front of the deck gets a cue");
      assert(!marked(aim.addScaledVector(new Vector3(1, 0, 0).applyQuaternion(view.quaternion), BOARD_LENGTH)),
        "The wall outside the deck projection stays intact");
    }
  }
}
assert.equal(draw(view.clone()), 0, "CRT feed");
assert(draw() > 0, "Return to desk");
deck.visible = false;
assert.equal(draw(), 0, "Hidden deck");
deck.visible = true;
flat.board.mode = "fall";
assert.equal(draw(), 0, "Fall dissolve");

view.aspect = 16 / 9;
view.fov = 50;
view.updateProjectionMatrix();
for (const line of ["loop", "flow"]) {
  const game = new SkateGame({ ...park, spawn: bowlStart(line)! }, () => {});
  const { frame, marked } = setup(game);
  game.input.set("up", true);
  const ray = new Raycaster();
  let visible = 0, hidden = 0, inverted = false;
  for (let i = 0; i < 180; i++) {
    game.update(1 / 60);
    frame();
    if (game.board.mode === "loop" && game.board.support.y < game.board.y) inverted = true;
    if (i % 6) continue;
    const aim = deck.getWorldPosition(new Vector3());
    ray.set(view.position, aim.clone().sub(view.position).normalize());
    const [hit] = ray.intersectObjects(stages, false);
    const blocked = !!hit && hit.distance < aim.distanceTo(view.position);
    if (hit) assert.equal(marked(hit.point), blocked, `${line} at frame ${i}`);
    if (line === "loop" && game.board.mode !== "loop") continue;
    if (blocked) hidden++;
    else visible++;
  }
  assert(visible && hidden, `${line} must include both open and obstructed sightlines`);
  if (line === "loop") assert(inverted);
}
for (const geometry of [model.base, ...model.stages, model.gallery, model.rooftop]) geometry.dispose();
material.dispose();
console.log("PASS: Clear flat ground, occluded park and loop cues, fall and CRT isolation.");
