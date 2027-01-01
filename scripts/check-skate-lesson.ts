import assert from "node:assert/strict";
import { Euler, Matrix4, PerspectiveCamera, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_LESSON } from "@/config/skateLesson";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { H } from "@/lib/skate/klodzkoPlan";
import { lessonMode, type SkateLesson } from "@/lib/skate/lesson";
import { createLessonCamera } from "@/lib/skate/lessonCamera";
import { PadSample } from "@/lib/skate/pad";
import { createPark } from "@/lib/skate/park";
import { SkateSession } from "@/lib/skate/session";

const { tick } = SKATE.ride;
const mode = (search = "") => lessonMode({ search, pathname: "/" });

function checkShot(lesson: SkateLesson, width: number, height: number) {
  const view = new PerspectiveCamera(75, width / height, .1, 1000);
  const lens = createLessonCamera();
  const world = new Matrix4().makeRotationY(.25).setPosition(1, 2, 3);
  const { current, pose } = lesson;
  const w = Math.min(width, height * current.width / current.height), h = w * current.height / current.width;
  lens.update(1);
  lens.frame(view, world, lesson, true, false);
  view.updateMatrixWorld();
  const rotation = new Euler(pose.roll, pose.yaw, pose.pitch, "YZX");
  for (const sign of [-1, 1]) {
    const [x, y] = sign < 0 ? current.tail : current.nose;
    const point = new Vector3(sign * BOARD_SHAPE.halfLength, BOARD_SHAPE.tip.y, 0)
      .applyEuler(rotation).add(pose).applyMatrix4(world).project(view);
    assert(Math.abs(point.x * width / 2 - (x - .5) * w) < 1);
    assert(Math.abs(point.y * height / 2 - (.5 - y) * h) < 1);
  }
  lens.frame(view, world, undefined, true, false);
  assert.equal(view.near, .1);
}

export function checkSkateLesson() {
  assert.equal(mode(), "first");
  assert.equal(mode("?lesson=0"), undefined);
  assert.equal(mode("?alamosa=front&line=carve"), undefined);
  assert.equal(lessonMode({ search: "", pathname: "/lab/case" }), undefined);
  const park = createPark(false);
  for (const delay of [0, 1, 36, 82]) {
    const run = new SkateSession(park, undefined);
    const ride = run.game;
    const { controls } = run;
    const reduced = delay === 1;
    run.time.current = SKATE.presentation.dropDuration;
    const preview = delay === 36;
    if (!preview) assert(ride.saveCheckpoint());
    const checkpoint = ride.checkpoint;
    run.rebuild.remaining = SKATE.fall.rebuild;
    run.startLesson(preview ? "preview" : "replay");
    assert.equal(run.rebuild.remaining, 0);
    const lesson = run.lesson!;
    assert.notEqual(run.game, ride);
    const step = () => run.update(tick, reduced);
    const until = (phase: SkateLesson["phase"]) => {
      for (let i = 0; i < 600 && lesson.phase !== phase && !lesson.done; i++) step();
      assert.equal(lesson.phase, phase);
    };
    const finishJump = () => {
      until("photo");
      assert.equal(run.game.board.mode, "air");
      for (const [w, h] of [[1440, 900], [390, 844]]) checkShot(lesson, w, h);
      until("next");
      assert.equal(run.game.board.mode, "ride");
    };
    controls.flick("ollie");
    until("try");
    assert.equal(lesson.frame, 0);
    controls.flick("heelflip");
    until("retry");
    until("try");
    const { x, z } = run.game.board;
    controls.flick("ollie");
    finishJump();
    assert.equal(run.game.board.x, x);
    assert.equal(run.game.board.z, z);
    until("watch");
    assert.equal(lesson.current.move, "kickflip");
    until("try");
    run.replayLesson();
    assert.equal(lesson.phase, "watch");
    until("try");
    controls.flick("ollie");
    until("retry");
    until("try");
    if (delay) {
      controls.flick("ollie");
      for (let i = 0; i < delay; i++) step();
      assert(lesson.waitingForFlip);
    }
    controls.flick("kickflip");
    finishJump();
    for (let i = 0; i < 150 && run.lesson; i++) step();
    assert.equal(run.lesson, undefined);
    assert.equal(run.game, ride);
    assert.equal(run.game.checkpoint, checkpoint);
    assert.equal(run.game.board.x, preview ? lesson.game.board.x : checkpoint!.x);
    assert.equal(run.game.board.z, preview ? lesson.game.board.z : checkpoint!.z);
    assert.equal(run.score.total, 0);
    assert.equal(run.book.landed.size, 0);
    assert.equal(mode(), "first");
    if (preview) {
      controls.set("up", true);
      for (let i = 0; i < 1 / tick; i++) step();
      assert.equal(run.game.board.mode, "ride");
      assert(run.game.board.x < lesson.game.board.x - H(2));
    }
  }

  const run = new SkateSession(park, undefined);
  run.time.current = SKATE.presentation.dropDuration;
  run.startLesson("first");
  const sample = new PadSample();
  for (const mask of [0, 1 << 13, 0, 1 << 1]) {
    assert(run.lesson);
    sample.mask = mask;
    sample.at += tick * 1000;
    run.pad.apply(sample, false);
    run.update(tick, false);
  }
  assert.equal(run.lesson, undefined);
  assert.equal(mode(), undefined);
  assert.equal(mode("?lesson=1"), "preview");
  localStorage.removeItem(SKATE_LESSON.key);
  console.log("PASS: tutorial turns, retries, guided kickflip, photo framing, gamepad skip and free ride continuity.");
}
