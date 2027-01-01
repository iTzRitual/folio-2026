import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { gzipSync } from "node:zlib";

function observeDock() {
  performance.setResourceTimingBufferSize(4000);
  const profile = window.__folioProfile;
  const dialog = () => document.querySelector("dialog[data-phase]");
  const entry = () => dialog()?.previousElementSibling;
  const game = () => dialog()?.querySelector("canvas[data-screen]");
  const main = () => document.querySelector(".js-only-app canvas[data-engine]");
  const camera = () => [[.2, .5], [.8, .5], [.5, .2], [.1, .95], [.5, .95], [.9, .95]].map(([u, v]) => profile.rasterPoint(u, v));
  const stats = { mainDraws: 0, gameDraws: 0, curvedDraws: 0, mainRaf: 0, gameRaf: 0, safari: 0, audioCreated: 0 };
  const pending = new Map();
  const sceneFrames = new WeakSet();
  const gameFrames = new WeakSet();
  const raf = window.requestAnimationFrame;
  const cancel = window.cancelAnimationFrame;
  let executing;
  window.requestAnimationFrame = callback => {
    const id = raf(now => {
      pending.delete(id);
      executing = callback;
      if (sceneFrames.has(callback)) stats.mainRaf++;
      if (gameFrames.has(callback)) stats.gameRaf++;
      try { callback(now); } finally { executing = null; }
    });
    pending.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = id => {
    pending.delete(id);
    cancel(id);
  };
  const audio = new Set();
  if (window.AudioContext) {
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        stats.audioCreated++;
        audio.add(this);
        this.addEventListener("statechange", () => {
          if (this.state === "closed") audio.delete(this);
        });
      }
    };
  }
  const contexts = new Set();
  const uploaded = new Set();
  stats.signalTextures = stats.gameTextures = 0;
  const safari = new WeakSet();
  const active = new WeakMap();
  const gl = WebGL2RenderingContext.prototype;
  const hook = (prototype, method, record) => {
    const original = prototype[method];
    prototype[method] = function (...args) {
      record.apply(this, args);
      return original.apply(this, args);
    };
  };
  hook(gl, "getUniformLocation", function (program, name) {
    if (name === "u_pageTexture") safari.add(program);
  });
  hook(gl, "useProgram", function (program) {
    contexts.add(this);
    active.set(this, program);
  });
  for (const method of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
    hook(gl, method, function () {
      if (this.canvas.dataset?.engine) {
        stats.mainDraws++;
        if (safari.has(active.get(this))) stats.safari++;
        if (executing) sceneFrames.add(executing);
      } else if (this.canvas.closest?.("dialog[data-phase]")) {
        stats.gameDraws++;
        if (method === "drawElements" && arguments[1] > 300) stats.curvedDraws++;
        if (executing) gameFrames.add(executing);
      }
    });
  }

  const media = {};
  hook(HTMLMediaElement.prototype, "play", function () {
    if (this instanceof HTMLVideoElement && this.src.includes("/ps1-generations/")) media.clip = this;
  });
  const pen = CanvasRenderingContext2D.prototype;
  const raster = (canvas, x, y) => [x / canvas.width, 1 - y / canvas.height];
  const icons = new Map();
  let toolbar, go, menu, terminal, editor, line, dock, boot;
  const actions = new Map();
  for (const method of ["texImage2D", "texSubImage2D"]) {
    hook(gl, method, function (...args) {
      if (!terminal || args.at(-1) !== terminal) return;
      const texture = this.getParameter(this.TEXTURE_BINDING_2D);
      if (!texture || uploaded.has(texture)) return;
      uploaded.add(texture);
      if (this.canvas.dataset?.engine) stats.signalTextures++;
      else stats.gameTextures++;
    });
  }
  hook(gl, "deleteTexture", texture => uploaded.delete(texture));
  hook(pen, "roundRect", function (x, y, w, h, radius) {
    if (w !== h || radius !== w * .24) return;
    const height = this.canvas.height - this.getTransform().f;
    if (y < height * .6) return;
    if (dock !== this.canvas) icons.clear();
    dock = this.canvas;
    icons.set(x, raster({ width: this.canvas.width, height }, x + w / 2, y + h / 2));
  });
  hook(pen, "fillText", function (text, x, y) {
    if ((text === "NM  /  LINE 01" || text === "natan — iTerm2") && this.canvas.hasAttribute("data-boot")) {
      if (this.canvas !== terminal) {
        terminal = this.canvas;
        actions.clear();
        boot = { size: [terminal.width, terminal.height], start: performance.now(), draws: 0, terminal: 0 };
      }
      boot.draws++;
      if (text === "NM  /  LINE 01") boot.line ??= performance.now();
      else boot.terminal++;
    }
    if (text === "./null" && this.canvas === terminal) boot.typed ??= performance.now();
    if (text === "PID 0000  /  NULL_" && this.canvas === terminal) boot.pid ??= performance.now();
    if (text === "[ COPY 01 ]" && this.canvas === terminal) boot.firstCopy ??= performance.now();
    if (text === "[ COPY 07 ]" && this.canvas === terminal) boot.lastCopy ??= performance.now();
    if (text === "NULL_" && this.canvas === terminal && this.canvas.hasAttribute("data-boot")) boot.title ??= performance.now();
    if (text === "Go" && y < this.canvas.height * .05) {
      toolbar = this.canvas;
      go = raster(toolbar, x + this.measureText(text).width / 2, y);
      menu = null;
    }
    if (text === "NULL_" && this.canvas === toolbar) menu = raster(toolbar, x + this.measureText(text).width / 2, y);
    if (this.canvas === terminal && ["Return to desktop", "New run", "Settings", "Continue", "[Esc] Menu"].includes(text)) {
      const pt = new DOMPoint(x + (this.textAlign === "left" ? this.measureText(text).width / 2 : 0), y).matrixTransform(this.getTransform());
      actions.set(text, raster(this.canvas, pt.x, pt.y));
    }
    if (text === "folio-2026 — Visual Studio Code" || text === "Files" && this.fillStyle === "#65bfff") editor = this.canvas;
    if (this.canvas === editor && this.fillStyle === "#858585" && !line) line = text;
  });
  hook(pen, "clearRect", function () {
    if (this.canvas === editor) line = null;
    if (this.canvas === dock) icons.clear();
  });
  window.dockQA = {
    stats, main, dialog, game, camera, entry,
    get ready() { return entry()?.hidden === false && !entry().closest("[inert]") && !dialog().open; },
    get desk() { return document.querySelector("[data-record-distance]")?.offsetTop - innerHeight; },
    get line() { return line; },
    get boot() { return terminal?.isConnected ? boot : null; },
    get clip() {
      const { clip } = media;
      return clip && {
        src: clip.getAttribute("src"), paused: clip.paused, readyState: clip.readyState,
        width: clip.videoWidth, height: clip.videoHeight, time: clip.currentTime,
      };
    },
    point(name) {
      const action = actions.get(name === "exit" ? "Return to desktop" : name);
      if (action) {
        const rect = terminal.getBoundingClientRect();
        return terminal.parentElement.hasAttribute("data-tv") ? profile.rasterPoint(...action)
          : { x: rect.x + action[0] * rect.width, y: rect.y + (1 - action[1]) * rect.height };
      }
      if (name === "gaming") return innerWidth < 600 ? profile.rasterPoint(.855, .83) : profile.rasterPoint(.903, .861);
      const index = document.querySelector("[data-dock-app=clips]") ? { clips: 0, safari: 2, vscode: 3 } : { safari: 1, vscode: 2 };
      const uv = name === "go" ? go : name === "menu" ? menu : [...icons.values()][index[name]];
      return uv ? profile.rasterPoint(...uv) : null;
    },
    snapshot() {
      const canvas = game();
      const host = dialog();
      const focus = document.activeElement;
      const rect = (canvas ?? main())?.getBoundingClientRect();
      const connected = [...contexts].filter(context => !context.isContextLost());
      return {
        status: document.querySelector(".js-only-app")?.dataset.rendererStatus, time: performance.now(),
        bounds: rect && [rect.left, rect.top, rect.width, rect.height], opacity: canvas?.parentElement.style.opacity,
        phase: host?.dataset.phase, open: host?.open, ready: this.ready, hidden: document.hidden,
        onTV: !!canvas?.parentElement.hasAttribute("data-tv"),
        deskAction: !!document.querySelector('[aria-label="Back to desk"]')?.getClientRects().length,
        screen: canvas?.dataset.screen, busy: canvas?.dataset.busy, sameCanvas: !!canvas && canvas === terminal,
        focus: focus === canvas ? "game" : focus?.matches("[data-desktop-game=gaming]") ? "launcher" : focus?.tagName,
        inert: !!main()?.closest("[inert]"), locked: document.documentElement.style.overflow === "hidden", bodyLocked: document.body.style.overflow === "hidden",
        y: scrollY, desk: this.desk, viewport: [innerWidth, innerHeight], line, icons: icons.size,
        ...stats, contexts: connected.length, audio: audio.size, liveGameTextures: uploaded.size,
        raf: pending.size, pendingGame: [...pending.values()].filter(fn => gameFrames.has(fn)).length,
        pendingScene: [...pending.values()].filter(fn => sceneFrames.has(fn)).length,
        fonts: [...document.fonts].filter(font => font.family === "NullMono").length,
        canvases: host?.querySelectorAll("canvas").length, controls: document.querySelectorAll("[data-null-controls]").length,
      };
    },
  };
}

export async function checkNullDock(devtools, sessionId, base, out) {
  await mkdir(out, { recursive: true });
  const send = (method, params) => devtools.send(method, params, sessionId);
  const evaluate = expression => devtools.evaluate(expression, sessionId);
  const qa = expression => evaluate(`window.dockQA?.${expression}`);
  const snapshot = () => qa("snapshot()");
  const report = { date: new Date().toISOString(), base, checks: [], failures: [], cycles: [], screenshots: [] };
  const save = () => writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  const shot = async (name, target = sessionId) => {
    const { data } = await devtools.send("Page.captureScreenshot", { format: "jpeg", quality: 94, optimizeForSpeed: true }, target);
    await writeFile(path.join(out, name + ".jpg"), Buffer.from(data, "base64"));
    report.screenshots.push(name);
  };
  const wait = async (condition, label, timeout = 15_000, target = sessionId) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        const value = await devtools.evaluate(condition, target);
        if (value) return value;
      } catch (error) {
        if (!/Execution context was destroyed|Cannot find context/.test(error.message)) throw error;
      }
      await delay(65);
    }
    throw new Error(`Timeout waiting for ${label}: ${JSON.stringify(await snapshot())}`);
  };
  const check = async (name, action) => {
    console.log("Checking", name);
    const failures = report.failures.length;
    try {
      await action();
      if (failures === report.failures.length) report.checks.push(name);
    } catch (error) {
      console.error("FAIL", name, error.message);
      report.failures.push({ name, message: error.message, state: await snapshot().catch(() => null) });
      await shot("failure-" + name).catch(() => {});
    }
    await save();
    return report.failures.length === failures;
  };
  const metrics = (width, height, mobile) => send("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
  const key = async (key, modifiers = 0, target = sessionId) => {
    const codes = { Tab: 9, Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40, End: 35, " ": 32 };
    const code = key === " " ? "Space" : key.length === 1 ? "Key" + key.toUpperCase() : key;
    for (const type of ["keyDown", "keyUp"]) {
      await devtools.send("Input.dispatchKeyEvent", { type, key, code, modifiers, windowsVirtualKeyCode: codes[key] ?? key.toUpperCase().charCodeAt(0), text: key === "Enter" && type === "keyDown" ? "\r" : "" }, target);
    }
  };
  const point = name => wait(`dockQA.point("${name}")`, name + " projection", 4000);
  const move = position => send("Input.dispatchMouseEvent", { type: "mouseMoved", ...position });
  const click = async position => {
    for (const type of ["mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", { type, ...position, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
    }
  };
  const touch = async position => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [position] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const center = expression => wait(`(() => {
    const r = (${expression})?.getBoundingClientRect();
    return r?.width && r.height ? { x:r.x + r.width / 2, y:r.y + r.height / 2 } : null;
  })()`, expression);
  const activate = async (name, mobile = false) => {
    if (name === "gaming" && await evaluate("!!document.querySelector('[data-crt-window]')")) {
      await activate("go", mobile);
      return activate("menu", mobile);
    }
    if (!mobile) {
      await move(await point(name));
      await delay(220);
    }
    const target = await point(name);
    await (mobile ? touch : click)(target);
    return target;
  };
  const phase = (value, timeout) => wait(`dockQA.dialog()?.dataset.phase === "${value}"`, value, timeout);
  const screen = value => wait(`dockQA.game()?.dataset.screen === "${value}"`, value);
  const toDesk = async (mobile = false) => {
    if (!mobile) await move({ x: 720, y: 450 });
    await evaluate("scrollTo(0, dockQA.desk)");
    await wait("Math.abs(scrollY - dockQA.desk) <= 1 && !!document.querySelector('.workstation-html-overlay-hidden')", "desk scroll", 30_000);
    if (!mobile) {
      const tv = "document.querySelector('[data-scene-action=\"Use TV\"]:not([hidden])')";
      await wait(`!!${tv}`, "desk actions", 30_000);
      assert.equal(await qa("ready"), false, "The Gaming shortcut stays hidden before entering the CRT");
      await click(await center(tv));
      await wait("dockQA.ready", "Gaming available after entering the CRT", 30_000);
    }
    await delay(550);
  };
  const desk = async (mobile = false) => {
    await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await metrics(...(mobile ? [390, 844] : [1440, 900]), mobile);
    await send("Page.navigate", { url: new URL("/", base).href });
    await wait(`window.dockQA?.main() && document.querySelector('.js-only-app')?.dataset.rendererStatus === 'ready'
      && !document.querySelector('[data-loader-count]') && document.fonts.status === 'loaded'
      && getComputedStyle(document.documentElement).overflow !== 'hidden' && dockQA.desk > 0`, "workstation loader", 120_000);
    await toDesk(mobile);
  };
  const probe = await readFile(new URL("./portfolio-profile-probe.js", import.meta.url), "utf8");
  const resources = () => evaluate(`performance.getEntriesByType("resource")
    .filter(r => /\\/null\\/|games_null/.test(r.name))
    .map(r => ({ url: r.name, bytes: r.transferSize, status: r.responseStatus }))`);
  const gameChunks = () => report.chunks?.length && !report.chunks.some(url => url.includes("src_games_null_"))
    ? report.chunks : ["*src_games_null_*.js*"];
  const reduced = value => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: value ? "reduce" : "no-preference" }] });
  const wheel = (position, deltaY) => send("Input.dispatchMouseEvent", { type: "mouseWheel", ...position, deltaX: 0, deltaY });
  const scene = async () => {
    const start = await evaluate("__folioProfile.begin('desktop'); dockQA.snapshot()");
    await wait(`dockQA.stats.mainRaf > ${start.mainRaf + 2}`, "resumed portfolio animation");
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      includeCommandLineAPI: true, returnByValue: true, expression: `(() => {
        const { frames, endResources, errors, media } = __folioProfile.end();
        const listeners = target => Object.values(getEventListeners(target)).flat().length;
        const state = dockQA.snapshot();
        const doc = getEventListeners(document);
        return {
          ...state, resources: endResources, errors, camera: dockQA.camera(),
          orbitVideo: media.some(v => v.src?.endsWith("/projects/orbit/teaser.mp4")),
          documentEvents: { pointerdown: doc.pointerdown?.length ?? 0, visibilitychange: doc.visibilitychange?.length ?? 0 },
          app: document.querySelector("[data-crt-window=reader]") ? "safari" : frames.some(frame => frame.editor) ? "vscode" : state.safari > ${start.safari} ? "safari" : "desktop",
          listeners: { window: listeners(window), document: listeners(document), canvas: listeners(dockQA.main()) },
        };
      })()`,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const deviation = (a, b) => Math.max(...a.map(({ x, y }, i) => Math.hypot(x - b[i].x, y - b[i].y)));
  const play = async () => {
    await wait(`["playing","error"].includes(dockQA.dialog()?.dataset.phase)`, "game startup", 30_000);
    assert.equal((await snapshot()).phase, "playing", "Gaming must mount successfully");
    await screen("menu");
    await wait("dockQA.snapshot().pendingScene === 0 && dockQA.snapshot().opacity === '1'", "settled game frame");
    await delay(120);
  };
  const measure = async (ms = 400, covered = true) => {
    const start = await evaluate("__folioProfile.begin('sample'); dockQA.snapshot()");
    if (covered) await wheel({ x: 200, y: 190 }, 420);
    await delay(ms);
    if (covered && await qa(`stats.gameRaf === ${start.gameRaf}`)) {
      await wait(`dockQA.stats.gameRaf > ${start.gameRaf}`, "game animation", 4000);
    }
    const end = await snapshot();
    const { frames, longTasks } = await evaluate("__folioProfile.end()");
    const intervals = frames.map(frame => frame.interval).sort((a, b) => a - b);
    const percentile = fraction => intervals[Math.floor(intervals.length * fraction)];
    return {
      ms: Math.round(end.time - start.time), mainDraws: end.mainDraws - start.mainDraws, mainRaf: end.mainRaf - start.mainRaf,
      gameDraws: end.gameDraws - start.gameDraws, gameRaf: end.gameRaf - start.gameRaf, scrollDelta: end.y - start.y,
      frames: intervals.length, p50Ms: percentile(.5), p95Ms: percentile(.95), longTasks,
    };
  };
  const assertPlaying = (state, sample, mobile = false) => {
    assert.ok(state.open && state.locked && state.bodyLocked && state.inert && state.sameCanvas, "Modal owns input and reuses the boot canvas");
    assert.equal(state.controls, 1);
    assert.equal(state.onTV, !mobile);
    if (mobile) {
      assert.deepEqual(state.bounds, [0, 0, ...state.viewport], "Mobile game uses the available space");
    } else {
      const [x, y, w, h] = state.bounds;
      assert.ok(x > 0 && y > 0 && x + w < state.viewport[0] && y + h < state.viewport[1], "TV housing stays visible");
      assert.ok(Math.abs(w / h - 4 / 3) < .04 && state.curvedDraws > 0, "Game is projected through the glass");
      assert.equal(state.deskAction, false, "Desk shortcuts hidden during play");
    }
    assert.equal(state.opacity, "1");
    assert.equal(state.focus, "game");
    assert.equal(state.pendingScene, 0);
    assert.equal(sample.mainDraws, 0, "Covered portfolio issued GPU draws");
    assert.equal(sample.mainRaf, 0, "Covered portfolio RAF still running");
    assert.equal(sample.scrollDelta, 0, "Wheel moved the covered portfolio");
    assert.ok(sample.gameDraws > 0 && sample.gameRaf > 0, "Game must continue animating");
  };
  const idle = async name => {
    const sample = report[name] = await measure(1200, false);
    assert.ok(sample.mainDraws > 0 && sample.mainRaf > 0, "Portfolio rendering in " + name);
    assert.equal(sample.gameDraws, 0);
    assert.equal(sample.gameRaf, 0);
  };
  const exit = async () => {
    await key("ArrowUp");
    await wait(`document.querySelector('[data-null-controls] [role=status]')?.textContent.includes("Return to desktop")
      || document.querySelector('[data-null-controls][data-expanded] [data-action=exit][aria-current=true]')`, "keyboard exit choice", 3000);
    await key("Enter");
  };
  const restored = async () => {
    await phase("idle");
    await wait("dockQA.ready", "desktop input restored");
    await delay(320);
    return scene();
  };
  const assertReturn = (before, after) => {
    assert.equal(after.status, "ready");
    assert.deepEqual(after.bounds, [0, 0, ...before.viewport], "Full-size portfolio after game exit");
    assert.ok(!after.open && !after.locked && !after.bodyLocked && !after.inert && after.ready, "Desktop unlocked and interactive");
    assert.equal(after.canvases, 0);
    assert.equal(after.controls, 0);
    assert.equal(after.fonts, 0);
    assert.equal(after.pendingGame, 0);
    assert.equal(after.liveGameTextures, 0, "Released all textures sourced from the game canvas");
    assert.equal(after.audio, before.audio);
    assert.equal(after.contexts, before.contexts);
    assert.equal(after.focus, before.focus, "Focus restored");
    assert.equal(after.app, before.app, "Active window restored");
    if (before.app === "vscode") assert.equal(after.line, before.line, "Editor restored to the same line");
    assert.ok(Math.abs(after.y - before.y) <= 1, "Scroll restored");
    assert.ok(after.mainDraws > before.mainDraws && after.mainRaf > before.mainRaf, "Portfolio rendering resumed");
    const drift = deviation(before.camera, after.camera);
    assert.ok(drift <= 3, `CRT projection drifted by ${drift.toFixed(2)} px`);
    assert.deepEqual(after.errors, []);
  };
  const runState = () => evaluate(`JSON.parse(localStorage.getItem("folio.null.run.v1"))`);
  const pause = async first => {
    if (first) {
      await activate("New run");
      await screen("setup");
      await key("Enter");
    } else {
      assert.ok(await evaluate(`!!document.querySelector('[data-action="continue"]')`), "Stored run available");
      await key("Enter");
    }
    await screen("battle");
    if (first) {
      await delay(100);
      report.interrupted = await snapshot();
    } else {
      report.battle = { state: await snapshot(), sample: await measure(1100) };
      await shot("vscode-battle");
      await move(await evaluate("__folioProfile.rasterPoint(.898, .18)"));
      await wait(`document.querySelector('[data-action="pick:4"]')?.getAttribute("aria-pressed") === "true"`, "rightmost card on curved TV");
      await shot("vscode-card-five");
    }
    if (first) await key("Escape");
    else await activate("[Esc] Menu");
    await screen("pause");
    const run = await runState();
    if (first) {
      report.save = { seed: run.seed, seq: run.seq };
      await delay(220);
      await shot("pause");
      await key("Escape");
      await screen("battle");
      await key("Escape");
      await screen("pause");
    }
    assert.equal(run.seed, report.save.seed);
    assert.equal(run.seq, report.save.seq);
  };
  const cycle = async index => {
    const name = index === 1 ? "desktop" : index === 2 ? "safari" : "vscode";
    const item = { index, before: await scene() };
    report.cycles.push(item);
    assert.equal(item.before.app, name);
    if (index <= 3) await shot(name);
    item.dock = await activate("gaming");
    if (index <= 3) {
      await phase("opening", 5000);
      await wait("!!dockQA.boot?.pid", "Terminal overlay");
      await shot(name + "-terminal");
      await wait("!!dockQA.boot?.firstCopy", "Terminal copies");
      await shot(name + "-copies");
      await wait("!!dockQA.boot?.title", "NULL_ boot");
      await shot(name + "-boot");
      await wait("performance.now() > dockQA.boot.line + 380", "host connection");
      item.openingCamera = await qa("camera()");
      await shot(name + "-linked");
    }
    await play();
    item.boot = await qa("boot");
    item.playing = await snapshot();
    item.camera = await qa("camera()");
    item.sample = await measure(index <= 3 ? 1200 : 210);
    if (index === 1) {
      report.menuResources = await resources();
      report.chunks = await evaluate(`performance.getEntriesByType("resource")
        .filter(r => r.startTime >= ${item.before.time} && /\\/_next\\/static\\/chunks\\/.*\\.js(\\?|$)/.test(r.name))
        .map(r => r.name)`);
    }
    if (index <= 3) {
      await shot(name + "-menu");
      if (index !== 2) await pause(index === 1);
      if (index === 1) {
        await wait('performance.getEntriesByType("resource").filter(r => r.name.includes("/null/sfx/")).length >= 30', "battle sound library");
        report.resources = await resources();
      }
    }
    await exit();
    if (index <= 3) {
      await delay(140);
      item.closingCamera = await qa("camera()");
      await shot(name + "-closing");
    }
    item.after = await restored();
    item.drift = deviation(item.before.camera, item.after.camera);
    if (index <= 3 || index === 10) await shot(index === 10 ? "tenth-return" : name + "-return");
    console.log(`Return ${index} to ${item.after.app}, ${item.drift.toFixed(2)} px drift, ${item.sample.mainDraws} covered draws, ${item.after.resources.textures} textures`);
    assertPlaying(item.playing, item.sample);
    assert.equal(item.playing.y, item.before.y);
    assert.deepEqual(item.boot.size, [960, 720]);
    const { terminal, typed, pid, firstCopy, lastCopy, line, title } = item.boot;
    assert.ok(terminal && typed < pid && pid < firstCopy && firstCopy < lastCopy && lastCopy < line && line < title, "NULL_ types, replicates and takes over the CRT in order");
    for (const points of [item.openingCamera, item.camera, item.closingCamera].filter(Boolean)) {
      assert.ok(deviation(item.before.camera, points) < .5, "Use TV framing changed during Gaming");
      assert.ok(points[3].y - points[4].y > 5 && points[5].y - points[4].y > 5, "Top edge retains its curvature");
    }
    assertReturn(item.before, item.after);
    if (index === 3) assertPlaying(report.battle.state, report.battle.sample);
  };
  const editorWheel = async delta => {
    const position = await evaluate("__folioProfile.rasterPoint(.65,.5)");
    const before = await snapshot();
    await wheel(position, delta);
    await wait(`dockQA.line && dockQA.line !== ${JSON.stringify(before.line)}`, "editor scroll");
    assert.equal((await snapshot()).y, before.y);
    return qa("line");
  };
  const openEditor = async () => {
    await move({ x: 720, y: 450 });
    await delay(450);
    report.editor = { click: await activate("vscode") };
    await wait("dockQA.ready && !!dockQA.line", "VS Code file and window", 30_000);
    report.editor.line = await editorWheel(200);
    assert.equal((await scene()).app, "vscode");
    await idle("editorReady");
  };
  const go = async mobile => {
    const name = mobile ? "phone-go" : "desktop-go";
    const item = report[name] = { before: await scene() };
    item.go = await activate("go", mobile);
    await point("menu");
    await shot(name);
    item.menu = await activate("menu", mobile);
    await play();
    item.playing = await snapshot();
    item.sample = await measure();
    await activate("exit", mobile);
    if (!mobile) await move({ x: 720, y: 450 });
    item.after = await restored();
    assertPlaying(item.playing, item.sample, mobile);
    assertReturn(item.before, item.after);
  };
  const resizeTV = async () => {
    const item = report.resizeTV = { before: await scene(), frames: [] };
    await activate("gaming");
    await play();
    const initialBounds = (await snapshot()).bounds;
    for (const [width, height] of [[1280, 720], [1024, 768], [1920, 1080], item.before.viewport]) {
      const previous = await snapshot();
      await metrics(width, height, false);
      await wait(`Math.abs(scrollY - dockQA.desk) <= 1 && dockQA.snapshot().bounds[2] !== ${previous.bounds[2]}
        && dockQA.snapshot().gameDraws > ${previous.gameDraws} && dockQA.snapshot().mainDraws > ${previous.mainDraws}`, "resize TV");
      await delay(450);
      const frame = await snapshot();
      const camera = await qa("camera()");
      const [x, y, w, h] = frame.bounds;
      assert.ok(Math.abs(2 * x + w - width) < 3 && Math.abs(2 * y + h - height) < 3, "Projection centered after resize");
      if (width === item.before.viewport[0] && height === item.before.viewport[1]) {
        assert.deepEqual(frame.bounds, initialBounds, "The same viewport must reproduce the original CRT framing");
      }
      assert.ok(Math.abs((camera[1].x - camera[0].x) / w - .61) < .02, "Game follows the new lens");
      assert.equal(frame.screen, "menu");
      item.frames.push({ frame, camera });
      await shot("resize-tv-" + width);
      await activate("Settings");
      await screen("settings");
      await key("Escape");
      await screen("menu");
      await delay(250);
    }
    await activate("exit");
    item.after = await restored();
    assertReturn(item.before, item.after);
  };
  const tabTo = async (target, reverse = false) => {
    for (let n = 0; n < 32 && !await evaluate(target); n++) await key("Tab", reverse ? 8 : 0);
    assert.ok(await evaluate(`(${target}) && document.activeElement.matches(':focus-visible')`), target);
  };
  const focusLauncher = (reverse = false) => tabTo("document.activeElement.matches('[data-desktop-game=gaming]')", reverse);
  const keyboard = async () => {
    await focusLauncher();
    await shot("keyboard-launcher");
    const actions = "document.activeElement.textContent === 'Actions' && !!document.activeElement.closest('[data-crt-desktop]')";
    await tabTo(actions);
    for (const checked of [true, false]) {
      await key("Enter");
      await key("ArrowDown");
      await key("ArrowDown");
      await wait(`document.activeElement.matches('[role=menuitemcheckbox][aria-checked="${checked}"]')`, "Game results");
      await key(checked ? " " : "Escape");
      await wait(actions, "Actions menu closed");
    }
    await focusLauncher(true);
    const before = await scene();
    assert.equal(before.focus, "launcher");
    await key("Enter");
    await play();
    const playing = await snapshot();
    await key("m");
    assert.ok(await evaluate(`JSON.parse(localStorage.getItem("folio.null.settings.v1")).muted`), "Mute shortcut");
    await key("m");
    await key("Tab");
    assert.ok(await evaluate("!!document.activeElement.closest('[data-null-controls]')"), "Tab focuses game controls");
    await key("Tab", 8);
    await key("v");
    await wait("!!document.querySelector('[data-null-controls][data-expanded]')", "actions view");
    await shot("keyboard-actions");
    await exit();
    report.keyboard = { before, playing, after: await restored() };
    await shot("keyboard-return");
    assertReturn(before, report.keyboard.after);
  };
  const lifecycle = async () => {
    const item = report.visibility = { before: await scene() };
    await activate("gaming");
    await play();
    await key("n");
    await screen("setup");
    await key("s");
    await wait("document.activeElement?.tagName === 'INPUT'", "seed editor");
    item.seed = await evaluate("document.activeElement.value");
    await send("Input.insertText", { text: "DRAFT" });
    await shot("seed-editor");
    const { targetId } = await devtools.send("Target.createTarget", { url: "about:blank" });
    try {
      await devtools.send("Target.activateTarget", { targetId });
      await wait("document.hidden && dockQA.dialog().dataset.phase === 'paused'", "hidden tab suspension", 6000);
      item.hidden = await snapshot();
    } finally {
      await send("Page.bringToFront");
      await devtools.send("Target.closeTarget", { targetId });
    }
    await wait("!document.hidden && document.activeElement?.textContent === 'Resume'", "explicit resume");
    assert.equal(await evaluate('!!document.querySelector(\'dialog[aria-label="Edit run seed"]\')'), false);
    await delay(320);
    item.paused = await snapshot();
    await shot("tab-paused");
    await key("Enter");
    await phase("playing");
    await wait(`dockQA.stats.gameRaf > ${item.paused.gameRaf}`, "game resumed");
    await screen("setup");
    await key("s");
    await wait("document.activeElement?.tagName === 'INPUT'", "seed editor after resume");
    assert.equal(await evaluate("document.activeElement.value"), item.seed);
    await key("Escape");
    await key("Escape");
    await screen("menu");
    await exit();
    item.after = await restored();
    assert.equal(item.paused.gameDraws, item.hidden.gameDraws);
    assert.equal(item.paused.gameRaf, item.hidden.gameRaf);
    assert.equal(item.paused.mainDraws, item.hidden.mainDraws);
    assertReturn(item.before, item.after);
  };
  const early = async () => {
    const item = report.early = { before: await scene() };
    await activate("gaming");
    await phase("opening", 5000);
    await delay(270);
    item.opening = await snapshot();
    await key("Escape");
    item.after = await restored();
    assert.ok(item.opening.locked && item.opening.open && item.opening.phase === "opening");
    assert.equal(item.after.gameDraws, item.before.gameDraws);
    assertReturn(item.before, item.after);
  };
  const contact = async () => {
    await click({ x: 80, y: 450 });
    await wheel({ x: 80, y: 450 }, -170);
    await wait("document.querySelector('[data-scene-item=screen]')?.getClientRects().length", "desk after leaving the CRT");
    assert.ok(await evaluate("Math.abs(scrollY - dockQA.desk) <= 1"), "The first wheel gesture stops at the desk");
    await wheel({ x: 80, y: 450 }, -170);
    await wait("scrollY < dockQA.desk - 40", "native wheel after exit");
    await key("End");
    const paper = `document.querySelector('main[aria-label="CV and contact"]')`;
    await wait(`document.activeElement?.matches("[data-cv-document]") &&
      ${paper}?.querySelector("a[download]")?.checkVisibility() && !${paper}.closest("[hidden],[inert]")`, "contact on End", 20_000);
    const preview = `${paper}.querySelector('a[aria-label^="Open full CV"]')`;
    report.contact = await evaluate(`({ before: ${preview}.href, download: ${paper}.querySelector("a[download]").href, y: scrollY })`);
    assert.equal(report.contact.before, report.contact.download);
    await click(await center(`${paper}.querySelector('[aria-label="Next CV page"]')`));
    await wait(`${preview}.hash === "#page=2"`, "interactive CV");
    report.contact.after = await evaluate(`${preview}.href`);
    await shot("contact");
    await click(await center(`${paper}.querySelector('[aria-label="Previous CV page"]')`));
    await wait(`${preview}.hash === ""`, "back to CV page one");
    report.contact.returned = await evaluate(`${preview}.href`);
    assert.equal(report.contact.before, report.contact.returned);
  };
  const motion = async () => {
    await reduced(true);
    await wait("matchMedia('(prefers-reduced-motion: reduce)').matches && !document.querySelector('[data-loop-distance]') && dockQA.ready", "reduced motion desktop");
    await delay(500);
    const item = report.reduced = { before: await scene() };
    await activate("gaming");
    await play();
    item.boot = await qa("boot");
    item.camera = await qa("camera()");
    await shot("reduced-menu");
    await exit();
    item.after = await restored();
    assert.equal(item.boot.draws, 1, "Reduced motion skipped boot animation");
    assert.ok(deviation(item.before.camera, item.camera) < 1, "Reduced motion keeps the Use TV framing");
    assertReturn(item.before, item.after);
  };
  const contextLoss = async () => {
    await activate("gaming");
    await play();
    const sourceOpacity = "getComputedStyle(dockQA.dialog().querySelector('canvas[data-screen]')).opacity";
    assert.equal(await evaluate(sourceOpacity), "0", "Only the CRT should be composited");
    await evaluate(`dockQA.dialog().querySelector('canvas[aria-hidden]').getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()`);
    await wait("!dockQA.dialog().querySelector('canvas[aria-hidden]') && !!dockQA.dialog().querySelector('div[aria-hidden]')", "game CRT fallback");
    assert.equal(await evaluate(sourceOpacity), "1", "Context loss must reveal the 2D game");
    await key("n");
    await screen("setup");
    await shot("game-context-loss");
    await key("Escape");
    await screen("menu");
    await exit();
    await restored();
    await activate("gaming");
    await play();
    await key("ArrowDown");
    await evaluate(`dockQA.main().getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()`);
    await wait(`document.querySelector('[data-renderer-status=failed]') && !dockQA.main() && !document.querySelector('dialog[open]')
      && document.documentElement.style.overflow !== "hidden" && document.body.style.overflow !== "hidden"
      && getComputedStyle(document.querySelector(".no-js-fallback")).display === "flex"`, "unlocked portfolio HTML fallback");
    await delay(300);
    report.fallback = await snapshot();
    await shot("portfolio-context-loss");
    assert.equal(report.fallback.audio, 0);
    assert.equal(report.fallback.controls, 0);
    assert.equal(report.fallback.pendingGame, 0);
    await wheel({ x: 720, y: 450 }, 400);
    await wait("scrollY > 0", "HTML fallback scroll");
  };
  const desktop = async () => {
    await desk();
    report.environment = await evaluate("__folioProfile.environment()");
    await check("cold-load", async () => {
      report.initial = await scene();
      await idle("ordinary");
      report.beforeLaunch = await resources();
      assert.deepEqual(report.beforeLaunch, [], "Game was requested before launch");
      assert.equal(report.initial.app, "desktop");
      for (const field of ["controls", "canvases", "audioCreated", "gameRaf", "gameDraws", "fonts"]) assert.equal(report.initial[field], 0, field);
    });
    await check("dock-1-desktop", () => cycle(1));
    await check("lazy-import", async () => {
      assert.ok(report.chunks?.length > 0, "Game scripts arrived on demand");
      assert.ok(report.resources.some(r => r.url.includes("/null/fonts/")), "Game fonts arrived on demand");
      const clips = list => new Set(list.filter(r => r.url.includes("/null/sfx/")).map(r => r.url)).size;
      assert.equal(clips(report.resources), 30, "All sounds loaded for combat");
      assert.deepEqual(report.resources.filter(r => r.status >= 400 || !r.status), []);
      if (process.argv.includes("--production")) {
        assert.equal(clips(report.menuResources), 7, "Only interaction sounds at launch");
        const scripts = await Promise.all(report.chunks.map(async url => {
          assert.equal(new URL(url).origin, new URL(base).origin);
          const response = await fetch(url);
          assert.equal(response.status, 200);
          const source = await response.text();
          assert.doesNotMatch(source, /Scenario preset|SCANNER FIXED|Replay seed \+ commands/);
          return gzipSync(source).length;
        }));
        const gzip = scripts.reduce((sum, n) => sum + n, 0);
        const assets = report.resources.reduce((sum, r) => sum + r.bytes, 0);
        report.transfer = { gzip, assets, total: gzip + assets };
        assert.ok(gzip < 300000 && gzip + assets < 1000000, "Lazy download budget");
      }
    });
    await check("open-safari", async () => {
      await activate("safari");
      await wait("dockQA.ready && !!document.querySelector('[data-crt-window=reader]')", "Safari window", 30_000);
      await move({ x: 720, y: 450 });
      await delay(450);
      assert.equal((await scene()).app, "safari");
    });
    await check("dock-2-safari", () => cycle(2));
    await check("open-vscode", openEditor);
    for (let index = 3; index <= 10; index++) {
      if (!(await qa("ready"))) break;
      await check("dock-" + index + "-vscode", () => cycle(index));
    }
    await check("ten-returns", async () => {
      assert.equal(report.cycles.filter(c => c.after).length, 10, "All ten launches returned");
      await idle("afterTen");
      report.editor.returnLine = await editorWheel(150);
      const baseline = report.initial;
      for (const { before, playing, after } of report.cycles) {
        const orbit = Number(after.orbitVideo) - Number(baseline.orbitVideo);
        assert.deepEqual(after.listeners, { ...baseline.listeners, document: baseline.listeners.document + 2 * orbit });
        for (const [event, count] of Object.entries(baseline.documentEvents)) {
          assert.equal(after.documentEvents[event], count + orbit, event);
        }
        assert.ok(after.signalTextures >= before.signalTextures + 2, "CRT textures uploaded on entry and return");
        assert.ok(playing.gameTextures > before.gameTextures && playing.liveGameTextures === 1, "Only the game CRT texture remains during play");
        assert.equal(after.audioCreated - before.audioCreated, 1);
        assert.equal(after.pendingScene, 1);
      }
    });
    await check("projected-clicks-and-resize", resizeTV);
    await check("early-escape", early);
    await check("desktop-go", () => go(false));
    await check("tab-visibility", lifecycle);
    await check("keyboard", async () => {
      if (await evaluate("!!document.querySelector('[data-crt-window=vscode]')")) {
        await evaluate("document.querySelector('[data-crt-window=vscode] > button').click()");
        await wait("dockQA.ready && !!document.querySelector('[data-desktop-game=gaming]')", "Desktop shortcut visible");
      }
      await keyboard();
    });
    await check("contact", contact);
    await toDesk();
    try {
      await check("reduced-motion", motion);
      await check("context-loss", contextLoss);
    } finally {
      await reduced(false);
    }
  };
  const acceptReport = async () => {
    await desk();
    const item = report.completed = { before: await scene() };
    await activate("gaming");
    await play();
    await key("Enter");
    await screen("battle");
    for (const phase of ["battle", "report"]) {
      await wait("dockQA.game()?.dataset.busy === 'false'", "end of deal");
      await key(" ");
      await screen("confirm");
      await key("Enter");
      await screen(phase);
    }
    await wait("dockQA.game()?.dataset.busy === 'false'", "end of defeat");
    await key("Enter");
    await screen("complete");
    await wait("dockQA.game()?.dataset.busy === 'false'", "run report");
    await shot("run-report");
    const checkpoint = await runState();
    assert.equal(checkpoint.report.status, "HALTED");
    await key("Enter");
    item.after = await restored();
    assertReturn(item.before, item.after);
    assert.deepEqual(await runState(), checkpoint, "Returning from the report preserved the final save");
    await shot("run-return");
  };
  const failedKeyboardLaunch = async () => {
    await desk();
    await focusLauncher();
    const item = report.failedKeyboard = { before: await scene() };
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Network.setBlockedURLs", { urls: gameChunks() });
    try {
      await key("Enter");
      await phase("error", 25_000);
      await wait('document.activeElement?.textContent === "Dismiss"', "Dismiss focus after import failure");
      await key("Enter");
      item.after = await restored();
      assertReturn(item.before, item.after);
      assert.equal(item.after.focus, "launcher");
    } finally {
      await send("Network.setBlockedURLs", { urls: [] });
      await send("Network.setCacheDisabled", { cacheDisabled: false });
    }
  };
  const alternate = async () => {
    await desk();
    const before = report.beforeBlock = await scene();
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Network.setBlockedURLs", { urls: gameChunks() });
    try {
      await activate("gaming");
      await phase("error", 25_000);
      report.blocked = { state: await snapshot(), resources: await resources() };
      await shot("import-error");
    } finally {
      await send("Network.setBlockedURLs", { urls: [] });
      await send("Network.setCacheDisabled", { cacheDisabled: false });
    }
    const blocked = report.blocked.state;
    assert.ok(!blocked.open && !blocked.locked && !blocked.bodyLocked && !blocked.inert);
    const failed = await evaluate(`performance.getEntriesByType('resource').filter(r => !r.responseStatus && r.name.includes("/_next/static/chunks/")).map(r => r.name)`);
    report.blocked.failed = failed;
    assert.ok(failed.some(url => report.chunks?.includes(url) || url.includes("src_games_null_")), "Intercepted a real game chunk");
    await check("open-standalone", standalone);
    assert.equal(await evaluate("location.pathname"), "/");
    await phase("error");
    await click(await center(`[...dockQA.entry().querySelectorAll('button')].find(b => b.textContent.trim() === 'Dismiss')`));
    await move({ x: 720, y: 450 });
    await wait(`dockQA.ready && (${deviation})(dockQA.camera(), ${JSON.stringify(before.camera)}) <= 1`, "pointer camera settled after Dismiss");
    report.dismissed = await restored();
    await shot("dismissed");
    await activate("vscode");
    await wait("dockQA.ready && !!dockQA.line", "editor after Dismiss", 30_000);
    report.afterDismiss = await scene();
    assert.equal(report.afterDismiss.app, "vscode");
    assertReturn(before, report.dismissed);
  };
  const standalone = async () => {
    const link = `dockQA.entry().querySelector('a[href="/null"][target="_blank"]')`;
    assert.equal(await evaluate(`${link}?.textContent.trim()`), "Open standalone");
    const tabs = async () => (await devtools.send("Target.getTargets")).targetInfos;
    const existing = new Set((await tabs()).map(t => t.targetId));
    const pointer = await center(link);
    await click(pointer);
    report.link = { pointer, after: await center(link), keyboardFallback: false };
    if (Math.abs(pointer.x - report.link.after.x) > 2 && !(await tabs()).some(t => !existing.has(t.targetId))) {
      report.link.keyboardFallback = true;
      await shot("link-shift");
      await key("Enter");
    }
    let tab;
    const until = Date.now() + 15_000;
    while (!tab && Date.now() < until) {
      tab = (await tabs()).find(t => !existing.has(t.targetId) && t.type === "page" && t.url === new URL("/null", base).href);
      if (!tab) await delay(80);
    }
    assert.ok(tab, "Standalone alternative opened /null in a fresh tab");
    try {
      const connection = await devtools.send("Target.attachToTarget", { targetId: tab.targetId, flatten: true });
      const target = connection.sessionId;
      await wait(`document.querySelector("canvas[data-screen=menu]") && !!document.querySelector("[data-null-controls]")`, "standalone menu", 30_000, target);
      report.alternate = await devtools.evaluate(`({ url:location.href, opener: !!window.opener, screen: document.querySelector("canvas[data-screen]").dataset.screen,
        portfolio: !!document.querySelector(".js-only-app"), exit: !!document.querySelector("[data-action=exit]") })`, target);
      await shot("standalone-alternative", target);
      assert.equal(report.alternate.opener, false);
      assert.equal(report.alternate.portfolio, false);
      assert.equal(report.alternate.exit, false);
      if (report.save) {
        await key("Enter", 0, target);
        await wait(`!!document.querySelector("canvas[data-screen=battle]")`, "standalone Continue", 15_000, target);
        report.alternate.seed = await devtools.evaluate(`JSON.parse(localStorage.getItem("folio.null.run.v1")).seed`, target);
        assert.equal(report.alternate.seed, report.save.seed);
        await shot("standalone-battle", target);
      }
    } finally {
      await devtools.send("Target.closeTarget", { targetId: tab.targetId });
      await send("Page.bringToFront");
    }
    assert.ok(!report.link.keyboardFallback, `Open standalone moved from ${pointer.x} to ${report.link.after.x} and missed the click`);
  };
  const pendingImport = async () => {
    const item = report.pending = { before: await scene() };
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Fetch.enable", { patterns: gameChunks().map(urlPattern => ({ urlPattern, resourceType: "Script" })) });
    try {
      item.dock = await activate("gaming", true);
      await phase("loading");
      item.loading = await snapshot();
      await shot("pending-import");
      await key("Escape");
      await phase("idle");
    } finally {
      await send("Fetch.disable");
      await send("Network.setCacheDisabled", { cacheDisabled: false });
    }
    item.loaded = await wait(`performance.getEntriesByType("resource")
      .find(r => r.responseStatus === 200 && (r.name.includes("src_games_null_") || ${JSON.stringify(report.chunks ?? [])}.includes(r.name)))?.name`, "late chunk response");
    item.after = await restored();
    assert.ok(item.loading.open && item.loading.locked && item.loading.controls === 0);
    assert.equal(item.after.gameDraws, item.before.gameDraws);
    assertReturn(item.before, item.after);
  };
  const mobile = async () => {
    await desk(true);
    await touch(await center(`document.querySelector('[aria-label="Log in to CRT"]:not([hidden])')`));
    await wait("dockQA.ready", "CRT login", 30_000);
    await shot("phone-dock");
    await check("escape-pending-import", pendingImport);
    report.phone = { before: await scene() };
    report.phone.gaming = await point("gaming");
    await touch(report.phone.gaming);
    await phase("opening", 5000);
    await wait("!!dockQA.boot?.pid", "phone Terminal");
    await shot("phone-terminal");
    await wait("performance.now() > dockQA.boot?.title + 80", "phone boot");
    await shot("phone-boot");
    await play();
    report.phone.playing = await snapshot();
    report.phone.sample = await measure(580);
    await shot("phone-game");
    await key("Enter");
    await screen("battle");
    await key("Escape");
    await screen("pause");
    await metrics(844, 390, true);
    await wait("dockQA.game()?.width === 844 && Math.abs(scrollY - dockQA.desk) <= 1 && dockQA.game().dataset.screen === 'pause'", "phone landscape");
    report.phone.landscape = await snapshot();
    await shot("phone-landscape");
    await metrics(390, 844, true);
    await wait("dockQA.game()?.width === 390 && Math.abs(scrollY - dockQA.desk) <= 1", "phone portrait");
    await shot("phone-pause");
    await activate("exit", true);
    report.phone.after = await restored();
    await shot("phone-return");
    assertPlaying(report.phone.playing, report.phone.sample, true);
    assertReturn(report.phone.before, report.phone.after);
    await check("phone-go", () => go(true));
    await check("phone-editor", async () => {
      report.phone.vscode = { x: 218, y: 490 };
      await touch(report.phone.vscode);
      await wait("dockQA.ready && !!dockQA.line", "mobile VS Code", 25_000);
      await shot("phone-vscode");
      await touch(await evaluate("__folioProfile.rasterPoint(.925,.92)"));
      const start = await qa("stats.mainRaf");
      await wait(`dockQA.stats.mainRaf >= ${start + 4} && dockQA.ready`, "mobile editor closed");
      await shot("phone-editor-closed");
    });
    await check("clips", async () => {
      report.phone.clips = await activate("clips", true);
      report.phone.video = await wait("dockQA.clip?.time > 4.2 && !dockQA.clip.paused && dockQA.clip.readyState >= 2 && dockQA.clip", "PlayStation playback", 25_000);
      await shot("phone-clips");
      await touch(await evaluate("__folioProfile.rasterPoint(.5,.5)"));
      await wait("dockQA.ready && dockQA.clip.paused", "clips return");
      await touch(await center(`document.querySelector('[aria-label="Back to desk"]:not([hidden])')`));
      await wait(`!!document.querySelector('[aria-label="Log in to CRT"]:not([hidden])')`, "CRT logout");
    });
  };
  await send("Page.enable");
  await send("Network.enable");
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: `${probe}\n(${observeDock.toString()})();` });
  try {
    await reduced(false);
    await check("desktop", desktop);
    await check("mobile", mobile);
    await check("keyboard-import-failure", failedKeyboardLaunch);
    await check("blocked-chunk", alternate);
    await check("accept-report", acceptReport);
  } finally {
    report.elapsedMs = Date.now() - Date.parse(report.date);
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    await send("Emulation.setEmulatedMedia", { features: [] });
    await send("Emulation.clearDeviceMetricsOverride");
    await save();
  }
  assert.equal(report.failures.length, 0, `See ${path.join(out, "report.json")}`);
  return `PASS: Desktop game checks saved in ${out}`;
}
