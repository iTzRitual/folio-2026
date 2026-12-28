import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { availableParallelism, loadavg } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const viewports = [[1440, 900, 1], [1920, 1080, 1], [390, 844, 3], [1440, 900, 2]];
const seed = "BAL-0001";
const round = value => Math.round(value * 100) / 100;

function installProbe() {
  if (window !== top) return;
  const counts = { raf: 0, paints: 0, uploads: 0, draws: 0 };
  const pending = new Map();
  const callbacks = new WeakSet();
  const changes = [];
  const errors = [];
  let canvas, display, quality, phase, previous;
  let paintStart, uploadStart, drawEnd, blurs = 0;
  const dimensions = element => [element.width, element.height];
  const backing = () => ({ quality, canvas: dimensions(canvas), crt: dimensions(display.gl.canvas) });
  const outstanding = () => [...pending.values()].filter(fn => callbacks.has(fn)).length;
  window.addEventListener("error", event => errors.push(event.message));
  window.addEventListener("unhandledrejection", event => errors.push(String(event.reason)));
  window.addEventListener("blur", event => { if (event.isTrusted) blurs++; });

  const pen = CanvasRenderingContext2D.prototype;
  const transform = pen.setTransform;
  pen.setTransform = function (...args) {
    if (this.canvas === canvas || this.canvas.matches?.('canvas[aria-label^="NULL_"]')) {
      canvas = this.canvas;
      counts.paints++;
      paintStart = performance.now();
    }
    return transform.apply(this, args);
  };
  const crt = WebGL2RenderingContext.prototype;
  const locate = crt.getUniformLocation;
  crt.getUniformLocation = function (program, name) {
    const location = locate.call(this, program, name);
    if (name === "glowLevels") display = { gl: this, glow: location };
    return location;
  };
  const uniform = crt.uniform2f;
  crt.uniform2f = function (location, near, far) {
    if (this === display?.gl && location === display.glow) {
      quality = far > 0 ? "high" : "low";
      changes.push({ ...backing(), phase: phase?.name ?? "setup", frame: phase?.frames.length ?? 0 });
    }
    return uniform.call(this, location, near, far);
  };
  const upload = crt.texSubImage2D;
  crt.texSubImage2D = function (...args) {
    if (this === display?.gl && args.at(-1) === canvas) {
      counts.uploads++;
      uploadStart = performance.now();
    }
    return upload.apply(this, args);
  };
  const draw = crt.drawArrays;
  crt.drawArrays = function (...args) {
    const result = draw.apply(this, args);
    if (this === display?.gl) {
      counts.draws++;
      drawEnd = performance.now();
    }
    return result;
  };

  const request = window.requestAnimationFrame;
  const cancel = window.cancelAnimationFrame;
  window.requestAnimationFrame = callback => {
    const id = request(timestamp => {
      pending.delete(id);
      const { paints, draws, uploads } = counts;
      const active = phase && canvas?.dataset.busy === "true";
      const start = performance.now();
      callback.call(window, timestamp);
      const end = performance.now();
      if (counts.paints !== paints) callbacks.add(callback);
      if (!callbacks.has(callback)) return;
      counts.raf++;
      if (!active || counts.paints === paints) return;
      phase.frames.push({
        at: start, cpu: end - start, quality, paints: counts.paints - paints,
        draws: counts.draws - draws, uploads: counts.uploads - uploads,
        paint: uploadStart - paintStart, submit: drawEnd - uploadStart,
      });
    });
    pending.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = id => {
    pending.delete(id);
    cancel(id);
  };

  window.__nullProfile = {
    begin(name) {
      phase = { name, frames: [] };
    },
    end() {
      const result = phase;
      phase = undefined;
      return result;
    },
    snapshot() {
      return {
        ...counts, at: performance.now(), pending: outstanding(), blurs, hidden: document.hidden, focused: document.hasFocus(),
        screen: canvas?.dataset.screen, busy: canvas?.dataset.busy === "true",
        controls: document.querySelectorAll("[data-null-controls]").length,
        canvases: document.querySelectorAll('main[aria-label="NULL_"] canvas').length,
        errors,
      };
    },
    environment() {
      const gl = display?.gl;
      if (!gl?.canvas.isConnected) throw Error("NULL_ WebGL2 CRT unavailable");
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      changes.length = 0;
      return {
        renderer: gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
        viewport: [innerWidth, innerHeight], dpr: devicePixelRatio,
        css: [canvas.clientWidth, canvas.clientHeight], initial: backing(),
      };
    },
    changes,
    leave() {
      previous = { canvas, gl: display.gl, controls: document.querySelector("[data-null-controls]") };
    },
    cleanup() {
      const old = previous;
      previous = undefined;
      return {
        detached: !old.canvas.isConnected && !old.controls.isConnected && !old.gl.canvas.isConnected,
        reset: old.canvas.width === 1 && old.canvas.height === 1 && !old.canvas.dataset.screen,
        contextLost: old.gl.isContextLost(),
      };
    },
  };
}

function distribution(values) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const quantile = p => round(values[Math.ceil(values.length * p) - 1]);
  return { p50: quantile(.5), p95: quantile(.95), max: quantile(1) };
}

function summarize(frames) {
  const intervals = frames.flatMap(frame => frame.interval === undefined ? [] : [frame.interval]);
  const ms = intervals.reduce((sum, dt) => sum + dt, 0);
  const total = field => frames.reduce((sum, frame) => sum + frame[field], 0);
  return {
    frames: frames.length, activeMs: round(ms), fps: ms ? round(1000 * intervals.length / ms) : null,
    frameMs: distribution(intervals), over25ms: intervals.filter(dt => dt > 25).length,
    cpuMs: distribution(frames.map(f => f.cpu)), paintMs: distribution(frames.map(f => f.paint)),
    crtSubmitMs: distribution(frames.map(f => f.submit)),
    paints: total("paints"), uploads: total("uploads"), draws: total("draws"),
  };
}

function delta(from, to) {
  return {
    ms: round(to.at - from.at), raf: to.raf - from.raf, paints: to.paints - from.paints,
    uploads: to.uploads - from.uploads, draws: to.draws - from.draws, pending: to.pending,
  };
}

export async function profileNull(devtools, sessionId, base, out) {
  const production = process.argv.includes("--production");
  const start = Date.now();
  const connected = () => !devtools.socket || devtools.socket.readyState === WebSocket.OPEN;
  const send = async (method, params) => {
    if (!connected()) throw Error("Browser disconnected");
    return devtools.send(method, params, sessionId);
  };
  const read = async expression => {
    if (!connected()) throw Error("Browser disconnected");
    return devtools.evaluate(expression, sessionId);
  };
  const probe = "window.__nullProfile";
  const canvas = 'document.querySelector("canvas[data-screen]")';
  const snapshot = () => read(probe + ".snapshot()");
  const save = lab => read(`JSON.parse(localStorage.getItem("folio.null.${lab ? "lab" : "run"}.v1"))`);
  const report = {
    date: new Date(start).toISOString(), base, production, seed, status: "running",
    logicalCpus: availableParallelism(), baseline: [], runs: [], checks: {},
    measurement: {
      baseline: "60 requestAnimationFrame intervals on about:blank before each viewport, excluding the first five frames.",
      fps: "Rendered game RAF intervals within each busy playback, including stalls. No gaps between actions.",
      cpuMs: "Game RAF callback wall time. Paint spans setTransform to texture upload. CRT submission spans upload through drawArrays, excluding asynchronous GPU execution.",
      quality: "CRT glowLevels.y > 0 indicates high quality. Backing sizes are physical pixels.",
    },
  };
  await mkdir(out, { recursive: true });
  const file = path.join(out, production ? "profile-production.json" : "profile.json");
  const write = () => writeFile(file, JSON.stringify(report, null, 2) + "\n");
  const wait = async (condition, label, timeout = 10000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      try {
        if (await read(`!!(${condition})`)) return;
      } catch (error) {
        if (!/Execution context was destroyed|Cannot find context/.test(error.message)) throw error;
      }
      await delay(60);
    }
    throw Error("Timed out waiting for " + label);
  };
  const expect = async screen => assert.equal(await read(canvas + "?.dataset.screen"), screen);
  const idle = () => wait(canvas + '?.dataset.busy === "false"', "playback to settle");
  const press = async (...keys) => {
    for (const key of keys) {
      const code = key === " " ? "Space" : key.length > 1 ? key : (/\d/.test(key) ? "Digit" : "Key") + key.toUpperCase();
      const virtual = { Enter: 13, Escape: 27 }[key] ?? key.toUpperCase().charCodeAt(0);
      for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", {
          type, key, code, windowsVirtualKeyCode: virtual, nativeVirtualKeyCode: virtual,
          text: key === "Enter" && type === "keyDown" ? "\r" : "",
        });
      }
    }
  };
  const tap = async x => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: 682 }] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const media = value => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });
  const checkSession = state => {
    assert.deepEqual(state.errors, []);
    assert.equal(state.controls, 1, "Expected one set of game controls");
    assert.equal(state.canvases, 2, "Expected one game canvas and one CRT");
    assert.ok(state.pending <= 1, "Multiple game RAF callbacks pending");
  };
  const quiet = async name => {
    const before = await snapshot();
    await delay(500);
    const after = await snapshot();
    const interval = delta(before, after);
    report.checks[name] = interval;
    assert.equal(interval.raf + interval.paints + interval.draws + interval.uploads + interval.pending, 0, name);
    assert.equal(after.busy, before.busy);
    assert.equal(after.screen, before.screen);
    return after;
  };
  const resumed = async before => {
    await wait(probe + ".snapshot().raf >= " + (before.raf + 3), "game RAF resume", 2000);
    const after = await snapshot();
    assert.ok(after.draws > before.draws && !after.hidden);
    assert.equal(after.busy, before.busy);
    checkSession(after);
    return delta(before, after);
  };
  const lifecycle = async () => {
    const checks = report.checks;
    await press("r");
    await idle();
    await expect("battle");
    await delay(350);
    const normal = await snapshot();
    await delay(600);
    checks.normalIdle = delta(normal, await snapshot());
    await press(" ");
    await expect("confirm");
    const active = await read(`(() => {
      const frame = document.createElement("iframe");
      frame.id = "null-profile-blur";
      frame.style.cssText = "position:fixed;left:-10px;width:1px;height:1px;border:0";
      document.body.append(frame);
      document.querySelector('[data-action="ok"]').click();
      const state = ${probe}.snapshot();
      frame.contentWindow.focus();
      return state;
    })()`);
    assert.ok(active.busy, "Confirmation must start the next cycle");
    const committed = await save();
    const blurred = await quiet("blur");
    assert.ok(blurred.blurs > active.blurs && !blurred.hidden && blurred.busy, "Expected window blur");
    await read(`${canvas}.focus(); document.getElementById("null-profile-blur").remove()`);
    checks.focusResume = await resumed(blurred);
    await send("Page.setWebLifecycleState", { state: "frozen" });
    let hidden;
    try {
      hidden = await quiet("hidden");
      assert.ok(hidden.hidden && hidden.busy, "Expected hidden playback");
    } finally {
      await send("Page.setWebLifecycleState", { state: "active" });
      await send("Page.bringToFront");
    }
    if (await read("document.hidden || !document.hasFocus()")) {
      await send("Emulation.setFocusEmulationEnabled", { enabled: true });
      checks.focusEmulation = true;
    }
    await wait(canvas + '?.dataset.screen === "pause"', "manual resume on return");
    await delay(550);
    await expect("pause");
    assert.ok(!(await snapshot()).busy, "Playback resumed without input");
    assert.deepEqual(await save(), committed, "Backgrounding changed the committed turn");
    checks.manualResume = true;
    await press("Enter");
    checks.visibleResume = await resumed(hidden);
    await read('document.querySelector(\'[data-action="skip"]\').click()');
    await idle();
    await expect("battle");
    assert.deepEqual(await save(), committed, "Pause, resume or skip changed the committed turn");
    checks.pauseResumeSkip = true;
    const settings = 'localStorage.getItem("folio.null.settings.v1")';
    const savedSettings = await read(settings);
    await read(`matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", event => {
      ${probe}.systemReduced = event.matches;
    }, { once: true })`);
    await media("reduce");
    await wait(probe + ".systemReduced === true", "system reduced motion");
    const reduced = await quiet("reducedIdle");
    assert.equal(await read(settings), savedSettings, "System motion must not overwrite player settings");
    await press("Escape");
    await expect("pause");
    await press("Escape");
    await expect("battle");
    const input = await snapshot();
    checks.reducedInput = delta(reduced, input);
    assert.ok(checks.reducedInput.draws >= 2, "Reduced motion blocked UI updates");
    const settled = await quiet("reducedAfterInput");
    await media("no-preference");
    checks.motionResume = await resumed(settled);
    assert.equal(await read(settings), savedSettings, "Restoring motion must preserve player settings");
    console.log("NULL_ blur, hidden, pause, skip, reduced idle and resume passed");
  };

  const preset = async () => {
    const toggle = 'document.querySelector("[data-null-lab] header button").click()';
    await read(toggle);
    await wait('document.querySelector("[data-null-lab] select")', "preset picker");
    await read(`(() => {
      const select = [...document.querySelectorAll("[data-null-lab] select")].find(el =>
        [...el.options].some(option => option.value === "EXTREME OVERFLOW"));
      select.value = "EXTREME OVERFLOW";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await read('[...document.querySelectorAll("[data-null-lab] button")].find(el => el.textContent === "Load preset").click()');
    await read(toggle);
    await read(canvas + ".focus()");
    await expect("battle");
    assert.equal((await save(true)).battle.protocol, "ROOT");
  };

  const run = async (route, mobile) => {
    const environment = await read(probe + ".environment()");
    const label = route + " " + environment.viewport.join("x") + " @" + environment.dpr;
    const result = { route, ...environment, loadAverage1m: round(loadavg()[0]), phases: [] };
    report.runs.push(result);
    assert.doesNotMatch(environment.renderer, /swiftshader|llvmpipe|software rasterizer/i, "Native GPU required");
    checkSession(await snapshot());
    const samples = [];
    const play = async (name, action, screen, skip = false) => {
      await read(`${probe}.begin(${JSON.stringify(name)})`);
      await action();
      let skipRoundTripMs;
      if (skip) {
        await delay(400);
        assert.ok((await snapshot()).busy, name + " ended before skip");
        const time = performance.now();
        await press("Enter");
        assert.ok(!(await snapshot()).busy, "Skip did not settle playback");
        skipRoundTripMs = round(performance.now() - time);
      }
      await idle();
      await expect(screen);
      const { frames } = await read(probe + ".end()");
      assert.ok(frames.length > 1, name + " produced no measurable animation");
      for (const [i, frame] of frames.entries()) {
        if (i) frames[i - 1].interval = frame.at - frames[i - 1].at;
        assert.ok(frame.paints && frame.draws && frame.uploads, name + " lost CRT composition");
      }
      samples.push(...frames);
      result.phases.push({ name, ...summarize(frames), skipRoundTripMs });
    };
    if (route === "/null") {
      await press("n", "s");
      await wait("document.activeElement?.tagName === 'INPUT'", "seed field");
      await send("Input.insertText", { text: seed });
      await press("Enter");
      await expect("setup");
      await play("deal", async () => {
        await press("Enter");
        if ((await snapshot()).screen === "confirm") await press("Enter");
      }, "battle");
      assert.equal((await save()).seed, seed);
      for (const [key, x, name] of [["1", 49, "inject"], ["2", 122, "amplify"]]) {
        await play(name, async () => {
          if (mobile) { await tap(x); await tap(x); }
          else await press(key, "Enter");
        }, "battle");
      }
      await play("overload", () => press("o", "Enter"), "report");
      assert.equal((await save()).report.status, "INFECTED");
      await press("Enter");
      await expect("map");
      await press("Escape");
      await read(`document.querySelector('[data-action="restart"]').click()`);
      await expect("confirm");
      await play("restart", () => press("Enter"), "battle");
      await play("end cycle", () => press(" ", "Enter"), "battle");
      await play("last cycle", () => press(" ", "Enter"), "report");
      assert.equal((await save()).report.status, "HALTED");
    } else {
      const live = await save();
      await preset();
      await play("extreme overflow", () => press("3", "Enter"), "battle");
      const full = await save(true);
      const { activations, base, mult } = full.battle;
      assert.equal(activations, 36);
      result.overflow = { activations, payload: String(BigInt(base) * BigInt(mult)) };
      await play("root access", () => press("o", "Enter"), "report");
      assert.equal((await save(true)).report.status, "ROOT ACCESS");
      await preset();
      await play("overflow skip", () => press("3", "Enter"), "battle", true);
      assert.deepEqual(await save(true), full, "Skip changed the overflow outcome");
      assert.deepEqual(await save(), live, "Lab changed the live save");
      result.overflow.skipMatched = true;
    }
    checkSession(await snapshot());
    result.active = summarize(samples);
    result.quality = Object.fromEntries([...new Set(samples.map(f => f.quality))].map(q =>
      [q, summarize(samples.filter(f => f.quality === q))]));
    result.changes = await read(probe + ".changes");
    const { fps, cpuMs, frames, draws, frameMs } = result.active;
    console.log(`${label}  ${fps} FPS  ${frames} frames  ${draws} draws  CPU p50/p95 ${cpuMs.p50}/${cpuMs.p95} ms  interval p95 ${frameMs.p95} ms  ${[result.initial, ...result.changes].map(c => c.quality + " " + c.canvas.join("x")).join(" -> ")}`);
    await write();
  };

  const ready = route => wait(`location.pathname === ${JSON.stringify(route)} && ${canvas}?.dataset.screen === "menu" && document.fonts.status === "loaded"`, route + " menu", 20000);
  await send("Page.enable");
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${installProbe})()` });
  try {
    report.browser = (await devtools.send("Browser.getVersion")).product;
    await media("no-preference");
    for (const [width, height, deviceScaleFactor] of viewports) {
      const mobile = width < 960;
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor, mobile });
      await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
      await send("Page.navigate", { url: "about:blank" });
      await wait('location.href === "about:blank" && document.readyState === "complete"', "blank baseline");
      const intervals = await read(`new Promise(resolve => {
        const times = [];
        function frame() {
          times.push(performance.now());
          if (times.length < 66) requestAnimationFrame(frame);
          else resolve(times.slice(6).map((t, i) => t - times[i + 5]));
        }
        requestAnimationFrame(frame);
      })`);
      report.baseline.push({
        viewport: [width, height], dpr: deviceScaleFactor, loadAverage1m: round(loadavg()[0]),
        fps: round(1000 * intervals.length / intervals.reduce((sum, t) => sum + t, 0)),
        frameMs: distribution(intervals),
      });
      await send("Page.navigate", { url: new URL("/null", base).href });
      await ready("/null");
      await run("/null", mobile);
      if (!report.checks.pauseResumeSkip) await lifecycle();
      if (production) continue;
      await read(probe + '.leave(); window.next.router.push("/lab/null")');
      await ready("/lab/null");
      const cleanup = await read(probe + ".cleanup()");
      report.runs.at(-1).cleanup = cleanup;
      assert.ok(Object.values(cleanup).every(Boolean), "Previous session did not release its surfaces");
      await run("/lab/null", mobile);
    }
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.error = error.message;
    report.lastState = await snapshot().catch(() => null);
    throw error;
  } finally {
    report.durationSeconds = round((Date.now() - start) / 1000);
    await write();
    if (connected()) await Promise.all([
      send("Page.removeScriptToEvaluateOnNewDocument", { identifier }),
      send("Emulation.setFocusEmulationEnabled", { enabled: false }),
      send("Emulation.setEmulatedMedia", { features: [] }),
      send("Emulation.setTouchEmulationEnabled", { enabled: false }),
      send("Emulation.clearDeviceMetricsOverride"),
    ]);
  }
  return `PASS NULL_ ${report.runs[0].renderer} in ${report.durationSeconds}s. Profile saved to ${file}`;
}
