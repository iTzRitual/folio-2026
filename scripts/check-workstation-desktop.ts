import assert from "node:assert/strict";
import "./check-crt-apps";
import { CONFIG } from "@/config/constants";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from "three";
import { actionProjection } from "@/components/Workstation/actionProjection";
import { workstationReveal } from "@/lib/phoneReveal";
import { createHintHistory, createScanClock } from "@/lib/sceneHints";
import { SCENE_HINTS, sceneTargets } from "@/config/sceneHints";
import { makeSurface, maskColors, newMasks } from "@/components/Workstation/Discovery/surface";
import { WorkstationDesktop, windowRecord, type DesktopPresentation, type WindowAppId } from "@/lib/workstationDesktop";

{
  const room = new Group();
  const material = new MeshBasicMaterial();
  const surface = new Mesh(new BoxGeometry(2.4, .04, 1), material);
  surface.name = "Desk_Tabletop";
  const crt = new Mesh(new BoxGeometry(.46, .43, .49), material);
  crt.name = "CRT_Housing";
  crt.position.set(.03, .235, -.16);
  room.add(surface, crt);
  const target = actionProjection(surface.name, crt.name);
  const camera = new PerspectiveCamera(38, 1.6, .01, 100);
  camera.position.set(-1.6, .81, 2.4);
  camera.lookAt(0, .1, 0);
  camera.updateMatrixWorld();
  const hit = (x: number, y: number, z: number) => {
    const p = new Vector3(x, y, z).project(camera);
    return target.contains((1 + p.x) * 720, (1 - p.y) * 450);
  };
  assert.ok(target.project(room, camera, 1440, 900));
  assert.ok(hit(0, .4, 0));
  assert.ok(hit(-1.09, .02, .44));
  assert.ok(hit(1.09, .02, -.4));
  assert.equal(hit(-1.1, .6, .4), false);
  assert.equal(hit(0, -.5, .52), false);
  surface.geometry.dispose();
  crt.geometry.dispose();
  material.dispose();
}

function visibleWindow(visible: WindowAppId | null) {
  return windowRecord(app => app === visible);
}

function fixture() {
  const desktop = new WorkstationDesktop();
  const visible = visibleWindow("safari");
  const amounts = windowRecord(() => 0);
  const prepared: WindowAppId[] = [];
  let available = true;
  const presentation: DesktopPresentation = {
    canPresent: () => available,
    isVisible: app => visible[app],
    prepareAnimation: app => { prepared.push(app); },
    present: (app, amount, shown) => { amounts[app] = amount; visible[app] = shown; },
  };
  const advance = (seconds = 2, fps = 60, reduced = false) => {
    for (let frame = 0; frame < Math.ceil(seconds * fps); frame++) desktop.update(1 / fps, reduced, presentation);
  };
  return { desktop, visible, amounts, prepared, presentation, advance, unavailable: () => { available = false; } };
}

for (const reduced of [true, false]) {
  const { desktop, presentation, visible, advance } = fixture();
  for (const app of ["finder", "music", "mail", "vscode", "reader", "music", "finder", "mail"] as const) {
    desktop.switchTo(app, reduced, presentation);
    advance(2, 60, reduced);
    assert.deepEqual(visible, visibleWindow(app));
    assert.equal(desktop.secondary, app);
    assert.equal(desktop.openApp, app);
    desktop.animateTo(app, 1, reduced, presentation);
    assert.equal(desktop.openApp, null);
    desktop.switchTo(app, reduced, presentation);
    assert.equal(desktop.openApp, app);
    assert.equal(desktop.animating, false);
    desktop.animateTo(app, 1, reduced, presentation);
    advance(1 / 60, 60, reduced);
    desktop.switchTo(app, reduced, presentation);
    assert.equal(desktop.openApp, null);
    advance(2, 60, reduced);
    assert.equal(desktop.openApp, app);
    const original = desktop.snapshot(presentation);
    const bridge = desktop.beginReturn(reduced, presentation);
    assert.equal(bridge?.sourceApp, app);
    desktop.restore(original, reduced, presentation);
    assert.deepEqual(desktop.snapshot(presentation), original);
    desktop.animateTo(app, 1, reduced, presentation);
    assert.equal(desktop.animating, true);
    advance(2, 60, reduced);
    assert.deepEqual(visible, visibleWindow(null));
    desktop.switchTo(app, reduced, presentation);
    advance(2, 60, reduced);
    assert.deepEqual(visible, visibleWindow(app));
    assert.equal(desktop.animating, false);
  }
  desktop.syncSafariReveal(0, reduced, presentation);
  assert.deepEqual(visible, visibleWindow("safari"));
  assert.equal(desktop.runtimes.mail.state, "minimized");
}

for (const fps of [30, 60, 120]) {
  const f = fixture();
  f.desktop.switchTo("vscode", false, f.presentation);
  assert.equal(f.desktop.pendingApp, "vscode");
  f.advance(0.2, fps);
  assert.ok(f.amounts.safari > 0 && f.amounts.safari < 1);
  f.advance(2, fps);
  assert.equal(f.desktop.activeApp, "vscode");
  assert.equal(f.desktop.pendingApp, null);
  assert.deepEqual(f.visible, visibleWindow("vscode"));
  assert.equal(f.desktop.runtimes.safari.state, "minimized");
  f.desktop.switchTo("safari", false, f.presentation);
  f.advance(2, fps);
  assert.equal(f.desktop.activeApp, "safari");
  assert.deepEqual(f.visible, visibleWindow("safari"));
  assert.equal(f.amounts.safari, 0);
  assert.equal(f.amounts.vscode, 1);
}

for (const app of ["finder", "music", "mail", "vscode", "reader"] as const) {
  const f = fixture();
  f.desktop.reset("safari", f.presentation);
  for (let cycle = 0; cycle < 2; cycle++) {
    f.desktop.switchTo(app, false, f.presentation);
    assert.equal(f.desktop.runtimes[app].animation?.from, 1);
    f.advance(.22);
    assert.ok(f.visible[app] && f.amounts[app] > 0 && f.amounts[app] < 1);
    f.advance();
    f.desktop.close(app, f.presentation);
    f.advance(.22);
    assert.ok(f.visible[app] && f.amounts[app] > 0 && f.amounts[app] < 1);
    f.advance();
    assert.equal(f.desktop.runtimes[app].state, "closed");
    assert.equal(f.visible[app], false);
  }
}

for (const closed of ["safari", "vscode"] as const) {
  const f = fixture();
  f.desktop.switchTo("vscode", false, f.presentation);
  f.advance(0.15);
  f.desktop.close(closed, f.presentation);
  assert.equal(f.desktop.pendingApp, null, `closing ${closed} cancels the switch`);
  f.advance();
  assert.equal(f.desktop.activeApp, null);
  assert.equal(f.visible.vscode, false);
  assert.equal(f.desktop.runtimes[closed].state, "closed");
  f.desktop.switchTo("safari", false, f.presentation);
  f.advance();
  f.desktop.animateTo("safari", 1, false, f.presentation);
  f.advance();
  assert.equal(f.desktop.activeApp, null);
  assert.equal(f.visible.vscode, false, "a later minimize must not execute the cancelled switch");
  f.desktop.switchTo("vscode", false, f.presentation);
  f.advance();
  assert.equal(f.desktop.activeApp, "vscode", "an explicit later command can open the cancelled target");
}

{
  const f = fixture();
  f.desktop.switchTo("vscode", false, f.presentation);
  f.advance(0.2);
  const amount = f.amounts.safari;
  f.desktop.switchTo("safari", false, f.presentation);
  assert.equal(f.amounts.safari, amount, "reversal starts at the current presentation");
  assert.equal(f.desktop.pendingApp, null);
  f.advance();
  assert.equal(f.desktop.activeApp, "safari");
  assert.equal(f.amounts.safari, 0);
  assert.equal(f.visible.vscode, false);
  f.desktop.close("vscode", f.presentation);
  assert.equal(f.desktop.activeApp, "safari", "closing a background app keeps the active window");
}

for (const reduced of [false, true]) {
  const f = fixture();
  assert.equal(f.desktop.beginReturn(reduced, f.presentation), null);
  f.desktop.switchTo("vscode", reduced, f.presentation);
  f.advance(2, 60, reduced);
  f.desktop.switchTo("safari", reduced, f.presentation);
  f.advance(reduced ? 0.05 : 0.2, 60, reduced);
  const before = f.desktop.snapshot(f.presentation);
  const bridge = f.desktop.beginReturn(reduced, f.presentation);
  assert.ok(bridge);
  assert.equal(bridge.sourceApp, "vscode");
  assert.equal(f.desktop.runtimes.vscode.animation, null);
  assert.equal(f.visible.safari, true);
  f.advance(2, 60, reduced);
  assert.deepEqual(bridge.snapshot, before, "paused return does not alter its snapshot");
  f.desktop.restore(bridge.snapshot, reduced, f.presentation);
  assert.deepEqual(f.desktop.snapshot(f.presentation), before);
  f.advance(2, 60, reduced);
  assert.equal(f.desktop.activeApp, "safari");
  assert.deepEqual(bridge.snapshot, before, "restored animation cannot mutate the stored snapshot");
  f.desktop.restore(bridge.snapshot, reduced, f.presentation);
  f.desktop.commitReturn(bridge.sourceApp, reduced, f.presentation);
  assert.equal(f.desktop.activeApp, "safari");
  assert.equal(f.desktop.pendingApp, null);
  assert.deepEqual(f.visible, visibleWindow("safari"));
  assert.equal(f.desktop.runtimes.vscode.state, "minimized");
  f.advance(2, 60, reduced);
  assert.equal(f.desktop.activeApp, "safari");
  f.desktop.switchTo("vscode", reduced, f.presentation);
  f.advance(2, 60, reduced);
  assert.equal(f.desktop.activeApp, "vscode");
}

{
  const f = fixture();
  f.desktop.close("safari", f.presentation);
  f.advance();
  const bridge = f.desktop.beginReturn(false, f.presentation);
  assert.ok(bridge);
  assert.equal(bridge.sourceApp, null);
  assert.equal(bridge.safariStartAmount, 1);
  f.desktop.restore(bridge.snapshot, false, f.presentation);
  assert.equal(f.visible.safari, false);
  assert.equal(f.desktop.activeApp, null);
  f.desktop.commitReturn(null, false, f.presentation);
  assert.equal(f.desktop.activeApp, "safari");
  assert.equal(f.visible.safari, true);
}

{
  const f = fixture();
  const before = f.desktop.snapshot(f.presentation);
  f.unavailable();
  f.desktop.switchTo("vscode", false, f.presentation);
  f.desktop.animateTo("safari", 1, false, f.presentation);
  assert.deepEqual(f.desktop.snapshot(f.presentation), before);
  assert.deepEqual(f.prepared, []);
}

const {
  GENIE_MINIMIZE_AT: minimize,
  GENIE_RESTORE_AT: restore,
  GENIE_DURATION: duration,
  GENIE_RESTORE_DURATION: restoreDuration,
  RETURN_BRIDGE_REVEAL_BREAKPOINT: bridge,
} = CONFIG.workstation;
assert.ok(bridge < restore && restore < minimize && minimize < 1);

for (const phone of [false, true]) {
  const { desktop, presentation, advance, visible } = fixture();
  desktop.switchTo("reader", false, presentation);
  advance();
  const phase = () => desktop.readerReturnPhase(phone);
  assert.equal(phase(), "cancelled");
  if (phone) desktop.animateTo("reader", 1, false, presentation);
  else desktop.switchTo("safari", false, presentation);
  advance(duration / 2);
  assert.equal(phase(), "minimizing");
  advance(duration / 2);
  assert.equal(phase(), phone ? "ready" : "restoring");
  advance(restoreDuration);
  assert.equal(phase(), "ready");
  assert.equal(visible.safari, !phone);
  assert.equal(visible.reader, false);
  desktop.switchTo("finder", false, presentation);
  assert.equal(phase(), "cancelled");
  if (phone) {
    advance();
    desktop.animateTo("finder", 1, false, presentation);
    advance(duration / 2);
    assert.equal(phase(), "minimizing");
    advance(duration / 2);
    assert.equal(phase(), "ready");
  }
}

function revealFixture() {
  const f = fixture();
  const reveal = (progress: number, reduced = false) =>
    f.desktop.syncSafariReveal(workstationReveal(progress, reduced), reduced, f.presentation);
  return { ...f, reveal };
}

for (const fps of [30, 60, 120]) {
  const held = revealFixture();
  const moving = revealFixture();
  for (const f of [held, moving]) {
    f.reveal(minimize - 0.001);
    f.advance(1, fps);
    assert.deepEqual(f.prepared, []);
    assert.equal(f.amounts.safari, 0);
    f.reveal(minimize);
    assert.equal(f.desktop.runtimes.safari.animation?.duration, duration);
  }
  for (let frame = 0; frame < Math.ceil(duration * fps); frame++) {
    held.reveal(minimize);
    moving.reveal(frame % 2 ? 1 : restore + 0.001);
    held.desktop.update(1 / fps, false, held.presentation);
    moving.desktop.update(1 / fps, false, moving.presentation);
    assert.equal(held.amounts.safari, moving.amounts.safari);
  }
  for (const f of [held, moving]) {
    assert.deepEqual(f.prepared, ["safari"]);
    assert.equal(f.desktop.activeApp, null);
    assert.deepEqual(f.visible, visibleWindow(null));
    f.reveal(restore + 0.001);
    assert.equal(f.desktop.runtimes.safari.state, "minimized");
    f.reveal(restore);
    assert.equal(f.desktop.runtimes.safari.animation?.duration, restoreDuration);
    f.advance(restoreDuration, fps);
    assert.equal(f.desktop.activeApp, "safari");
    assert.equal(f.amounts.safari, 0);
    assert.deepEqual(f.visible, visibleWindow("safari"));
  }
}

{
  const { desktop, amounts, reveal, presentation, advance } = revealFixture();
  reveal(1);
  advance(0.3);
  const mid = amounts.safari;
  assert.ok(mid > 0 && mid < 1);
  reveal(restore);
  assert.equal(desktop.runtimes.safari.animation?.from, mid);
  advance(0.05);
  assert.ok(amounts.safari < mid);
  reveal(minimize);
  assert.equal(desktop.runtimes.safari.animation?.from, amounts.safari);
  advance();
  reveal(bridge);
  assert.equal(desktop.beginReturn(false, presentation), null);
  reveal(0);
  assert.equal(amounts.safari, 0);
  assert.equal(desktop.runtimes.safari.animation, null);
}

for (const destination of [bridge, 0.02, 0]) {
  const { desktop, visible, amounts, presentation, advance, reveal } = revealFixture();
  for (const restoring of [false, true]) {
    reveal(1);
    advance();
    if (restoring) {
      reveal(restore);
      advance(0.1);
      assert.ok(amounts.safari > 0 && amounts.safari < 1);
    }
    reveal(destination);
    assert.equal(desktop.runtimes.safari.state, "open");
    assert.equal(desktop.runtimes.safari.animation, null);
    assert.equal(desktop.beginReturn(false, presentation), null);
    assert.equal(amounts.safari, 0);
    assert.equal(visible.safari, true);
  }
}

{
  const { desktop, visible, prepared, presentation, unavailable, reveal } = revealFixture();
  unavailable();
  desktop.commitReturn("vscode", true, presentation);
  reveal(1, true);
  assert.deepEqual(visible, visibleWindow(null));
  assert.equal(desktop.activeApp, null);
  assert.deepEqual(prepared, []);
  reveal(0, true);
  assert.equal(visible.safari, true);
}

{
  const { desktop, visible, amounts, presentation, advance, reveal } = revealFixture();
  for (const seconds of [0.3, 1]) {
    reveal(1);
    advance(seconds);
    const amount = amounts.safari;
    desktop.switchTo("safari", false, presentation);
    assert.equal(desktop.runtimes.safari.animation?.from, amount);
    advance();
    for (const position of [1, bridge, minimize, 1]) reveal(position);
    assert.equal(desktop.runtimes.safari.state, "open");
    assert.equal(visible.safari, true);
    reveal(0);
  }

  reveal(minimize);
  advance(0.3);
  desktop.switchTo("vscode", false, presentation);
  reveal(1);
  advance();
  assert.equal(desktop.activeApp, "vscode");
  assert.deepEqual(visible, visibleWindow("vscode"));
  desktop.close("vscode", presentation);
  advance();
  reveal(restore);
  assert.deepEqual(visible, visibleWindow(null));
  reveal(0);
  assert.deepEqual(visible, visibleWindow("safari"));

  reveal(1);
  advance();
  desktop.switchTo("vscode", false, presentation);
  const returning = desktop.beginReturn(false, presentation);
  assert.ok(returning && returning.sourceApp === "vscode");
  desktop.restore(returning.snapshot, false, presentation);
  reveal(1);
  assert.deepEqual(visible, visibleWindow("vscode"));
  reveal(0);
  assert.deepEqual(visible, visibleWindow("safari"));
  reveal(bridge, true);
  assert.deepEqual(visible, visibleWindow(null));
  assert.equal(desktop.runtimes.safari.animation, null);
  reveal(0, true);
  assert.equal(desktop.beginReturn(false, presentation), null);
  assert.equal(visible.safari, true);
}

console.log("PASS: Genie follows its clock after crossing the camera threshold, reverses in place and respects Dock commands at 30/60/120 FPS and reduced motion.");

{
  const values = new Map<string, string>();
  const session = () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  });
  const desk = createHintHistory(session, "desk");
  assert.equal(desk.seen("screen"), false);
  desk.mark("screen");
  assert.equal(desk.seen("screen"), true);
  assert.equal(desk.seen("panel"), false);
  assert.equal(desk.seen("back"), false);
  desk.mark("sleeve");
  assert.equal(desk.seen("player"), false);
  assert.equal(desk.seen("record"), false);
  desk.mark("player");
  assert.equal(desk.seen("record"), true);
  const restored = createHintHistory(session, "desk");
  assert.equal(restored.seen("screen"), true);
  assert.equal(restored.seen("sleeve"), true);
  assert.equal(restored.seen("player"), true);
  assert.equal(restored.seen("deck"), false);
  assert.equal(createHintHistory(session, "other").seen("screen"), false);
  const blocked = createHintHistory(() => { throw Error("Storage unavailable"); }, "desk");
  blocked.mark("deck");
  assert.equal(blocked.seen("deck"), true);
  assert.equal(blocked.seen("keyboard"), false);
}

for (const fps of [30, 60, 120]) {
  const clock = createScanClock();
  const dt = 1 / fps;
  assert.ok(clock.time < 0);
  for (let n = 0; n < fps; n++) clock.advance(dt);
  const phase = clock.radius;
  assert.ok(phase > 0 && phase < 1);
  for (let n = 0; n < Math.round(SCENE_HINTS.period * fps); n++) clock.advance(dt);
  assert.ok(Math.abs(clock.radius - phase) < 1e-8);
  clock.leave();
  assert.ok(clock.radius > 1.5, "A return to the desk must not retrigger the scanner");
  const paused = clock.time;
  clock.leave();
  assert.equal(clock.time, paused);
  for (let n = 0; n < fps * 5; n++) clock.advance(dt);
  assert.ok(clock.radius < 1, "The next scan includes previously used objects");
}
console.log("PASS: scene markers remember successful actions independently of the repeating scan.");

{
  const room = new Group();
  const camera = new PerspectiveCamera(45, 1, .1, 100);
  camera.position.z = 8;
  camera.updateMatrixWorld();
  const masks = newMasks();
  const box = new BoxGeometry();
  const wood = new MeshBasicMaterial();
  for (const key of ["leftSpeaker", "rightSpeaker"] as const) {
    const matte = new Scene();
    const surface = makeSurface(key, matte, masks);
    const cabinet = new Group();
    cabinet.name = sceneTargets[key].maskRoot;
    const body = new Mesh(box, wood);
    body.name = sceneTargets[key].names[0];
    const grille = new Mesh(box, wood);
    grille.position.x = .5;
    const helper = new Mesh(box, wood);
    helper.position.x = 40;
    helper.visible = false;
    cabinet.add(body, grille, helper);
    room.add(cabinet);
    surface.project(room, camera, 500, 500);
    assert.equal(matte.children.filter(part => part.visible).length, 2);
    assert.ok(surface.w > 0 && surface.w < 150);
    assert.ok(!maskColors[surface.channel].equals(maskColors[sceneTargets.player.channel]));
    const width = surface.w;
    grille.layers.set(1);
    surface.project(room, camera, 500, 500);
    assert.ok(surface.w < width);
    cabinet.visible = false;
    surface.project(room, camera, 500, 500);
    assert.ok(!surface.enabled);
    assert.ok(matte.children.every(part => !part.visible));
  }
  for (const mask of masks) mask.dispose();
  box.dispose();
  wood.dispose();
}
console.log("PASS: speaker scans include visible cabinet parts and stay separate from the record player.");
