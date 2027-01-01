import assert from "node:assert/strict";
import { SKATE } from "@/config/skate";
import { KLODZKO } from "@/config/skateKlodzko";
import { ALAMOSA_DECK } from "@/config/skatePipe";
import { lineFrame, makeGrindLines } from "@/lib/skate/edges";
import { landingTime } from "@/lib/skate/flightPose";
import { SkateGame } from "@/lib/skate/game";
import { BalanceDrag } from "@/lib/skate/gesture";
import { rideKeys } from "@/lib/skate/keyboard";
import { H, mini, X, Z } from "@/lib/skate/klodzkoPlan";
import { PadSample, SkatePad } from "@/lib/skate/pad";
import { BOARD_LENGTH, createPark } from "@/lib/skate/park";
import { bowlPoint, parkFrame } from "@/lib/skate/pipePlan";

const park = createPark(false);
const copings = makeGrindLines(park).filter(line => line.kind === "coping");
const { end } = KLODZKO;
const { tick } = SKATE.ride;
const noop = () => {};

function onCoping({ grindPoint: point }: SkateGame) {
  return point && copings.some(line => {
    const at = point[line.axis];
    return at >= line.start && at <= line.end && point.y === line.heightAt(at)
      && point[line.axis === "x" ? "z" : "x"] === lineFrame(line, at).cross;
  });
}

function bowl(name: string, u: number, w: number, yaw: number) {
  const [x, z] = bowlPoint(u, w);
  return { name, x, z, yaw: yaw + parkFrame.yaw, lip: H(ALAMOSA_DECK) };
}

const tall = { name: "Tall", x: X(29), z: Z(6.65), yaw: 0, lip: H(end.height) };
const extension = { name: "Extension", x: X(29), z: Z(11.3), yaw: 0, lip: H(end.vertHeight) };
const [x, z] = mini.turn.rows(H(end.run))[32];
const { dx, dz } = mini.turn.frame(x, z);
const reach = H(end.run + .7);
const turn = { name: "Turn", x: x - dx * reach, z: z - dz * reach, yaw: Math.atan2(-dz, dx), lip: H(end.height) };
const west = bowl("West", -11, -4.2, Math.PI);
const deep = bowl("Deep", 17, 0, 0);
const north = bowl("North", 12, -10, Math.PI / 2);
const near = bowl("Near", 6.8, 0, -Math.PI / 2);
const far = bowl("Far", 6.8, 0, Math.PI / 2);

type Action = "Space" | "RB" | "coast" | "release" | "kickflip" | "RMB" | "KeyG" | "RT";

function run(line: typeof tall, action: Action, variant?: "approach" | "early" | "cancel" | "late" | "KeyA" | "KeyD") {
  const { x, z, yaw, lip } = line;
  const label = [line.name, action, variant].filter(Boolean).join(" ");
  const events: string[] = [];
  const game = new SkateGame({ ...park, spawn: { x, z, yaw } }, e => events.push(e.type === "trick" ? e.name : e.type));
  const { input, board: b } = game;
  const along = (x: number, z: number) => x * Math.cos(yaw) - z * Math.sin(yaw);
  const transfer = action === "Space" || action === "RB";
  const catchInput = action === "RMB" || action === "KeyG" || action === "RT";
  const pad = new SkatePad(input, noop, noop, noop);
  const sample = new PadSample();
  function buttons(mask: number) {
    sample.mask = 1 | mask;
    pad.apply(sample, false);
  }
  if (action === "RB" || action === "RT") buttons(action === "RB" ? 1 << 5 : 0);
  else {
    input.set(rideKeys.KeyW, true);
    input.set(rideKeys.Space, !catchInput && action !== "coast");
  }

  let drag: BalanceDrag | undefined;
  function hold(down: boolean) {
    if (action === "RT") buttons(down ? 1 << 7 : 0);
    if (action === "KeyG") input.set(rideKeys.KeyG, down);
    if (action === "RMB") {
      if (down) drag = new BalanceDrag(input, 0, 0);
      else drag!.finish();
    }
  }

  function advance(ticks: number, mode: typeof b.mode) {
    for (let i = 0; i < ticks; i++) {
      game.update(tick);
      assert.equal(b.mode, mode, label + " expected " + mode);
      if (mode === "grind") assert(onCoping(game), label + " lost coping contact");
    }
  }
  function until(done: () => boolean, phase: string) {
    for (let i = 0; i < 240; i++) {
      game.update(tick);
      if (done()) return;
      assert(b.mode === "ride" || b.mode === "air", label + " entered " + b.mode);
    }
    assert.fail(label + " missed " + phase);
  }

  until(() => b.vy > 0 && b.y > lip - H(.12), "approach");
  assert.equal(b.mode, "ride", label);
  if (variant === "early") hold(true);
  if (action === "release") input.set(rideKeys.Space, false);
  if (action === "kickflip") input.flick("kickflip");
  until(() => b.mode === "air", "takeoff");
  assert(b.vy > 0 && Math.abs(b.y - lip) < H(action === "kickflip" ? .13 : .03), label + " takeoff height");
  const departure = along(b.x, b.z);
  if (action === "Space") input.set(rideKeys.Space, false);

  const steer = variant === "KeyA" || variant === "KeyD" ? variant : undefined;
  if (catchInput && variant !== "late" && variant !== "early" && variant !== "approach") {
    advance(10, "air");
    hold(true);
    if (steer) input.set(rideKeys[steer], true);
    if (variant === "cancel") {
      advance(3, "air");
      assert(b.vy > 0, label + " still rising");
      hold(false);
    }
  }
  until(() => b.vy < 0, "descent");
  assert.equal(b.mode, "air", label);
  assert(b.y > lip + H(.1), label + " clearance");
  if (variant === "approach") {
    until(() => landingTime(b, lip) <= .055, "approach");
    assert(b.y > lip, label + " above coping");
    hold(true);
  }
  if (variant === "late") {
    until(() => b.y < lip + H(.08), "lip");
    assert.equal(b.mode, "air", label);
    assert(b.y > lip, label + " above coping");
    hold(true);
  }
  until(() => b.mode !== "air", "landing");

  if (catchInput && variant !== "cancel" && variant !== "late") {
    assert.equal(b.mode, "grind", label);
    assert(onCoping(game) && Math.abs(b.y - lip) < H(.03), label + " coping contact");
    if (steer) input.set(rideKeys[steer], false);
    const startX = b.x, startZ = b.z;
    advance(12, "grind");
    hold(false);
    advance(18, "grind");
    const travel = (b.x - startX) * Math.sin(yaw) + (b.z - startZ) * Math.cos(yaw);
    assert(Math.abs(travel) > BOARD_LENGTH / 2, label + " travel along coping");
    if (steer) assert.equal(Math.sign(travel), steer === "KeyA" ? -1 : 1, label);
    assert.deepEqual(events, ["grind", steer ? "50-50 Grind" : "Boardslide", "hold", "hold"], label);
    return;
  }

  assert.equal(b.mode, "ride", label);
  if (!transfer) {
    assert(b.y < lip && b.vy < 0 && along(b.vx, b.vz) < 0, label + " reentry");
    if (variant === "late") advance(30, "ride");
    assert.deepEqual(events, action === "kickflip" ? ["pop", "Kickflip", "Quarter Air", "land"] : ["land"], label);
    if (variant === "late" && action !== "RT") {
      hold(false);
      advance(2, "ride");
      hold(true);
      advance(1, "manual");
    }
    return;
  }

  const distance = () => along(b.x, b.z) - departure;
  assert(Math.abs(b.y - lip) < H(.03) && distance() > 0 && along(b.vx, b.vz) > 0, label + " deck landing");
  assert.deepEqual(events, ["land"], label);
  until(() => {
    assert(along(b.vx, b.vz) > 0 && !b.braking, label + " forward motion");
    if (line !== extension) assert.equal(b.mode, "ride", label + " rollout");
    return b.mode === "ride" && distance() > BOARD_LENGTH * .65;
  }, "tail clearance");
  assert(b.y >= (line === extension ? H(end.bank.height) : lip - H(.03)), label + " on deck");
  assert.deepEqual(events, line === extension ? ["land", "land"] : ["land"], label);
}

for (const line of [tall, extension, turn, west, deep, north, near, far]) {
  run(line, "Space");
  run(line, "RB");
  run(line, "coast");
  run(line, "RMB", "early");
  for (const control of ["RMB", "KeyG", "RT"] as const) {
    run(line, control);
    run(line, control, "approach");
    run(line, control, "cancel");
    run(line, control, "late");
  }
}
for (const line of [tall, west]) {
  run(line, "KeyG", "KeyA");
  run(line, "KeyG", "KeyD");
}
for (const line of [extension, west]) {
  run(line, "release");
  run(line, "kickflip");
}

console.log("PASS: quarter and bowl rollbacks, deck transfers, deliberate coping grinds, cancellations and late catches.");
