import assert from "node:assert/strict";
import { CONFIG } from "@/config/constants";
import { workstationReveal } from "@/lib/phoneReveal";
import { WorkstationDesktop, type DesktopPresentation, type WindowAppId } from "@/lib/workstationDesktop";

function fixture() {
  const desktop = new WorkstationDesktop();
  const visible = { safari: true, vscode: false };
  const amounts = { safari: 0, vscode: 0 };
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

for (const fps of [30, 60, 120]) {
  const f = fixture();
  f.desktop.switchTo("vscode", false, f.presentation);
  assert.equal(f.desktop.pendingApp, "vscode");
  f.advance(0.2, fps);
  assert.ok(f.amounts.safari > 0 && f.amounts.safari < 1);
  f.advance(2, fps);
  assert.equal(f.desktop.activeApp, "vscode");
  assert.equal(f.desktop.pendingApp, null);
  assert.deepEqual(f.visible, { safari: false, vscode: true });
  assert.equal(f.desktop.runtimes.safari.state, "minimized");
  f.desktop.switchTo("safari", false, f.presentation);
  f.advance(2, fps);
  assert.equal(f.desktop.activeApp, "safari");
  assert.deepEqual(f.visible, { safari: true, vscode: false });
  assert.equal(f.amounts.safari, 0);
  assert.equal(f.amounts.vscode, 1);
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
  assert.deepEqual(f.visible, { safari: true, vscode: false });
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

{
  const { desktop, visible, amounts, presentation, advance } = fixture();
  const {
    GENIE_REVEAL_START: start,
    GENIE_REVEAL_END: end,
    RETURN_BRIDGE_REVEAL_BREAKPOINT: bridge,
  } = CONFIG.workstation;
  const seek = (progress: number, reduced = false) =>
    desktop.seekSafariReveal(workstationReveal(progress, reduced), presentation);
  assert.ok(bridge < start && start < end && end < 1);

  const samples = Array.from({ length: 101 }, (_, i) => i / 100);
  for (const expected of [...samples, ...samples.slice().reverse()]) {
    seek(start + (end - start) * expected);
    assert.ok(Math.abs(amounts.safari - expected) < 1e-12);
    assert.equal(visible.safari, expected < 1);
  }

  for (const target of [bridge, 0]) {
    seek(1);
    seek(target);
    assert.equal(desktop.beginReturn(false, presentation), null);
    assert.equal(amounts.safari, 0);
    assert.equal(visible.safari, true);
  }

  for (const progress of [(start + end) / 2, 1]) {
    seek(progress);
    const amount = amounts.safari;
    desktop.switchTo("safari", false, presentation);
    assert.equal(desktop.runtimes.safari.animation?.from, amount);
    advance();
    for (const position of [1, bridge, end, 1]) seek(position);
    assert.equal(desktop.runtimes.safari.state, "open");
    assert.equal(visible.safari, true);
    seek(0);
  }

  seek((start + end) / 2);
  desktop.switchTo("vscode", false, presentation);
  seek(1);
  advance();
  assert.equal(desktop.activeApp, "vscode");
  assert.deepEqual(visible, { safari: false, vscode: true });
  desktop.close("vscode", presentation);
  seek(start);
  assert.deepEqual(visible, { safari: false, vscode: false });
  seek(0);
  assert.deepEqual(visible, { safari: true, vscode: false });

  seek(1);
  assert.equal(desktop.activeApp, null);
  assert.equal(desktop.runtimes.safari.state, "minimized");
  assert.deepEqual(visible, { safari: false, vscode: false });
  desktop.switchTo("vscode", false, presentation);
  const returning = desktop.beginReturn(false, presentation);
  assert.ok(returning && returning.sourceApp === "vscode");
  desktop.restore(returning.snapshot, false, presentation);
  seek(1);
  assert.deepEqual(visible, { safari: false, vscode: true });
  seek(0);
  assert.deepEqual(visible, { safari: true, vscode: false });
  seek(bridge, true);
  assert.deepEqual(visible, { safari: false, vscode: false });
  seek(0, true);
  assert.equal(desktop.beginReturn(false, presentation), null);
}

console.log("PASS: the Safari reveal reverses, yields to Dock commands and resets on return. Desktop commands and return snapshots work at 30/60/120 FPS and in both motion modes.");
