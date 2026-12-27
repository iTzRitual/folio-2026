import assert from "node:assert/strict";

function observeLoader() {
  const sample = window.loadingSample = { values: [], exit: 0, revealShaders: 0, earlyLine: false, lineSeen: false, painted: false };
  const webgl = WebGL2RenderingContext.prototype;
  const lines = new WeakSet();
  const progress = new WeakMap();
  const getLocation = webgl.getUniformLocation;
  webgl.getUniformLocation = function(program, name) {
    const location = getLocation.call(this, program, name);
    if (location && name === "uIsLeft") lines.add(program);
    if (location && name === "uProgress") progress.set(location, program);
    return location;
  };
  const setFloat = webgl.uniform1f;
  webgl.uniform1f = function(location, value) {
    if (!sample.exit && lines.has(progress.get(location))) {
      sample.lineSeen = true;
      if (value > 0 && document.querySelector("[data-loader-count]")) sample.earlyLine = true;
    }
    return setFloat.call(this, location, value);
  };
  const animate = Element.prototype.animate;
  Element.prototype.animate = function(frames, options) {
    if (this.closest('[aria-label="Loading portfolio"]') &&
        (frames[1]?.opacity === 0 || (frames[1]?.transform === "scaleX(1)" && sample.values.length > 1))) {
      sample.painted = sample.values.at(-1) === 100;
    }
    return animate.call(this, frames, options);
  };
  const shaderSource = webgl.shaderSource;
  webgl.shaderSource = function(shader, source) {
    if (source.includes("uniform vec2 uBlockRadiusUv;")) sample.revealShaders++;
    shaderSource.call(this, shader, source);
  };
  function frame(now) {
    const strip = document.querySelector("[data-loader-count]");
    if (strip) {
      const height = strip.firstElementChild.getBoundingClientRect().height;
      const value = Math.round(-new DOMMatrixReadOnly(getComputedStyle(strip).transform).m42 / height);
      if (Number.isFinite(value) && sample.values.at(-1) !== value) sample.values.push(value);
    } else if (sample.values.length) {
      sample.exit = now;
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function holdRoomModel() {
  const fetchResource = window.fetch;
  window.fetch = async (...args) => {
    const resource = args[0];
    const url = new URL(resource instanceof Request ? resource.url : resource, location.href);
    if (url.pathname.endsWith("/qck-hard.glb")) {
      await new Promise(resolve => { window.releaseRoomModel = resolve; });
    }
    return fetchResource(...args);
  };
}

export async function checkLoadingBrowser(devtools, sessionId, base) {
  const send = (method, params) => devtools.send(method, params, sessionId);
  const evaluate = expression => devtools.evaluate(expression, sessionId);
  const wait = async expression => {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out waiting for ${expression}`);
  };
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${observeLoader.toString()})()` });
  for (const { hold, reduced = false } of [{}, { hold: true }, { hold: true, reduced: true }]) {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }] });
    const delay = hold && await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${holdRoomModel.toString()})()` });
    await send("Page.navigate", { url: new URL("/", base).href });
    if (delay) {
      await wait(`typeof window.releaseRoomModel === 'function' && !!document.querySelector('[data-renderer-status="ready"]')`);
      await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: delay.identifier });
      await wait("window.loadingSample.values.some(value => value >= 60)");
      const start = await evaluate("window.loadingSample.values.at(-1)");
      await evaluate("new Promise(resolve => setTimeout(resolve, 2200))");
      const progress = await evaluate(`window.loadingSample.values.filter(value => value > ${start})`);
      assert(progress.length >= Math.min(3, 99 - start), `Counter stopped at ${start} while waiting for a model: ${progress}`);
      assert(await evaluate("window.loadingSample.values.at(-1) < 100"), "A held model keeps progress below 100");
      assert.equal(await evaluate("window.loadingSample.exit"), 0, "A pending room model keeps the repeat loader open");
      await evaluate("window.releaseRoomModel()");
    }
    await wait("window.loadingSample?.exit > 0");
    const { values, exit, revealShaders, earlyLine, lineSeen, painted } = await evaluate("window.loadingSample");
    assert(lineSeen && !earlyLine, "The profession lines stay at zero until the loader is gone");
    assert(painted, "The browser gets a frame at 100 before the exit animation starts");
    assert.equal(values.at(-1), 100, `Loader finishes at 100 (reduced motion: ${reduced})`);
    assert(values.length > 1 && values.every((value, i) => !i || value > values[i - 1]), `Counter reversed: ${values}`);
    await evaluate("window.scrollTo(0, document.querySelector('[data-record-distance]').offsetTop - innerHeight)");
    await wait("!!document.querySelector('.workstation-html-overlay-hidden') && scrollY >= document.querySelector('[data-record-distance]').offsetTop - innerHeight - 1");
    const assets = await evaluate(`performance.getEntriesByType("resource").filter(r => new URL(r.name).pathname.startsWith("/glbs/")).map(r => ({name: r.name, end: r.responseEnd}))`);
    assert(assets.some(r => r.name.includes("/qck-hard.glb")), "Room accessories loaded");
    assert(assets.every(r => r.end <= exit), "Every visit prepares all models before exit");
    if (!reduced) {
      assert(revealShaders > 0, "Bio reveal shader prepared");
      await evaluate("new Promise(resolve => setTimeout(resolve, 750))");
      assert.equal(await evaluate("window.loadingSample.revealShaders"), revealShaders, "Entering the room reuses the prepared bio shader");
    }
  }
  return "PASS: cold and repeat loaders advance to 100 and support immediate workstation entry with normal and reduced motion.";
}
