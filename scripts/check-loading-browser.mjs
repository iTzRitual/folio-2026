import assert from "node:assert/strict";

function observeLoader() {
  const sample = window.loadingSample = { values: [], positions: [], passage: [], exit: 0, revealShaders: 0, earlyHero: false, painted: false, raster: false, cleared: false };
  const webgl = WebGL2RenderingContext.prototype;
  const upload = webgl.texSubImage2D;
  webgl.texSubImage2D = function(...args) {
    if (args.at(-1)?.src?.endsWith("/pressings/shelf.webp")) sample.shelf = performance.now();
    return upload.apply(this, args);
  };
  const shaderSource = webgl.shaderSource;
  webgl.shaderSource = function(shader, source) {
    if (source.includes("uniform vec2 uBlockRadiusUv;")) sample.revealShaders++;
    shaderSource.call(this, shader, source);
  };
  function frame(now) {
    const strip = document.querySelector("[data-loader-count]");
    if (strip) {
      const phase = document.querySelector('[data-passage="studio"]')?.dataset.state;
      if (phase && sample.passage.at(-1) !== phase) sample.passage.push(phase);
      const digits = strip.querySelector("[data-loading-value]");
      const value = Number.parseInt(digits?.textContent, 10);
      const marker = strip.querySelector("[data-loading-marker]");
      if (value === 100 && marker && !marker.hidden && marker.style.getPropertyValue("--wash") === "100%") sample.cleared = true;
      if (Number.isFinite(value) && sample.values.at(-1) !== value) {
        sample.values.push(value);
        if (marker && !marker.hidden && marker.offsetWidth > 0) {
          if (!sample.raster && value > 0 && value < 100) {
            const signal = digits.parentElement;
            const style = getComputedStyle(signal);
            sample.raster = signal.textContent.endsWith("%") && style.backgroundClip === "text"
              && style.backgroundImage.includes("repeating-linear-gradient") && style.getPropertyValue("--wash").trim() === "0%";
          }
          const { left, right } = marker.getBoundingClientRect();
          sample.positions.push({ value, left, right, width: innerWidth });
        }
      }
      if (value === 100 && digits?.getClientRects().length) sample.painted = true;
      if (value < 100 && document.querySelector("[data-hero-title]:not([hidden])")) sample.earlyHero = true;
    } else if (sample.values.length) {
      sample.exit = now;
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function holdRoomModel(file = "/qck-hard.glb") {
  const fetchResource = window.fetch;
  window.fetch = async (...args) => {
    const resource = args[0];
    const url = new URL(resource instanceof Request ? resource.url : resource, location.href);
    if (url.pathname.endsWith(file)) {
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
      try { if (await evaluate(expression)) return; }
      catch (error) {
        if (!/Execution context was destroyed|Cannot find context|Inspected target navigated/.test(error.message)) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out waiting for ${expression}`);
  };
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1360, height: 850, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${observeLoader.toString()})()` });
  for (const { hold, reduced = false } of [{}, { hold: true }, { hold: true, reduced: true }]) {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }] });
    const delay = hold && await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${holdRoomModel.toString()})()` });
    await send("Page.navigate", { url: new URL("/", base).href });
    if (delay) {
      await wait(`typeof window.releaseRoomModel === 'function' && !!document.querySelector('[data-renderer-status="ready"]')`);
      await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: delay.identifier });
      await wait("window.loadingSample.values.length >= 4");
      await evaluate("new Promise(resolve => setTimeout(resolve, 2200))");
      const progress = await evaluate("window.loadingSample.values.at(-1)");
      assert(progress > 0 && progress < 100, "A held model shows partial progress until the room is ready");
      assert.equal(await evaluate("window.loadingSample.exit"), 0, "A pending room model keeps the repeat loader open");
      await evaluate("window.releaseRoomModel()");
    }
    await wait("window.loadingSample?.exit > 0");
    const { values, positions, exit, revealShaders, earlyHero, painted, raster, cleared } = await evaluate("window.loadingSample");
    assert(!earlyHero, "The CRT has the only visible heading until the counter is complete");
    await wait("!!document.querySelector('[data-hero-title]:not([hidden])')");
    assert(!await evaluate("document.body.innerText.includes('Scroll to explore CV')"), "No scroll hint after the handoff");
    if (reduced) {
      assert(!positions.length, "Reduced motion keeps the percentage stationary");
    } else {
      assert(raster && cleared, "The digits and percent sign share the CRT raster and clear before leaving at 100%");
      assert(positions.length > 3 && positions[0].value === 0 && positions.at(-1).value === 100);
      const margin = positions[0].left;
      assert(margin > 0 && margin < positions[0].width * .2);
      for (const [i, { value, left, right, width }] of positions.entries()) {
        assert(left >= 0 && right <= width, `Counter left the viewport at ${value}%`);
        assert(!i || left >= positions[i - 1].left - .5, `Counter reversed at ${value}%`);
        const distance = width - 2 * margin - (right - left);
        assert(Math.abs((left - margin) / distance * 100 - value) < 1.1, `Counter and number diverged at ${value}%`);
      }
    }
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
  for (const [hash, mobile, reduced] of [["", false, false], ["#studio", false, false], ["#desk", true, false], ["#cv", false, true], ["#cv", true, true], ["#studio", true, false]]) {
    if (hash) {
      await send("Page.navigate", { url: "about:blank" });
      await wait("location.href === 'about:blank'");
    }
    const width = mobile ? 390 : 1360;
    const height = mobile ? 844 : 850;
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }] });
    if (hash) await send("Page.navigate", { url: new URL("/" + hash, base).href });
    else {
      assert.equal(await evaluate("location.hash"), "");
      const origin = await evaluate("performance.timeOrigin");
      await send("Page.reload");
      await wait(`performance.timeOrigin !== ${origin} && performance.getEntriesByType('navigation')[0]?.type === 'reload'`);
    }
    if (mobile && !reduced && hash !== "#cv") {
      await wait("window.loadingSample?.passage.includes('open')");
      await send("Emulation.setDeviceMetricsOverride", { width: height, height: width, deviceScaleFactor: 1, mobile });
    }
    await wait(`window.loadingSample?.exit > 0 && document.documentElement.style.overflow !== "hidden" &&
      document.querySelector('[data-passage="studio"]')?.dataset.state === "rest"`);
    const { values, passage } = await evaluate("window.loadingSample");
    assert.equal(values.at(-1), 100);
    assert.deepEqual(passage.filter(phase => phase === "charge" || phase === "open"), reduced ? [] : ["charge", "open"]);
    const offset = await evaluate(`(() => {
      const spacer = document.querySelector("[data-record-distance]");
      return scrollY - (spacer.offsetTop - innerHeight + (location.hash === "#cv" ? spacer.offsetHeight : 0));
    })()`);
    assert(Math.abs(offset) <= 1, `${hash || "Reload"} reached the requested scene without a gesture`);
  }
  await send("Page.navigate", { url: "about:blank" });
  await wait("location.href === 'about:blank'");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setEmulatedMedia", { features: [] });
  await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: ["*edifier-r1280dbs*", "*/pressings/shelf.webp*"] });
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 205000, uploadThroughput: 625000 });
  await send("Page.navigate", { url: new URL("/", base).href });
  const read = '[...document.querySelectorAll("button")].find(b => b.textContent === "Read portfolio")';
  await wait("!!" + read);
  await evaluate(read + ".click()");
  await wait('document.activeElement?.matches("[data-renderer-fallback=true]") && !document.querySelector(".js-only-app") && document.body.style.overflow !== "hidden"');
  assert.equal(await evaluate('document.querySelectorAll("main").length'), 1);
  await evaluate("scrollTo(0, 800)");
  await wait("scrollY > 750");
  await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await evaluate('document.querySelector("[data-renderer-fallback=true] button").click()');
  const studio = 'document.querySelector("[data-passage=studio]:not([hidden])")';
  await wait(studio + ' && !document.querySelector("[data-loader-count]")');
  assert.equal(await evaluate('document.querySelector("[data-studio-status]").dataset.studioStatus'), "ready");
  await evaluate(studio + ".click()");
  await wait(`!!document.querySelector('button[aria-label="Log in to CRT"]:not([hidden])')`);
  assert.ok(await evaluate('performance.getEntriesByType("resource").some(r => r.name.includes("edifier-r1280dbs") && !r.transferSize)'));
  assert.ok(await evaluate('performance.getEntriesByType("resource").some(r => r.name.includes("/pressings/shelf.webp") && !r.transferSize)'));
  await send("Network.setBlockedURLs", { urls: [] });
  for (const [width, height, file] of [[390, 844, "paper.glb"], [844, 390, "phone.glb"]]) {
    await send("Page.navigate", { url: "about:blank" });
    await wait("location.href === 'about:blank'");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true });
    const delay = await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${holdRoomModel})("/hands-e/${file}")` });
    await send("Page.navigate", { url: new URL("/", base).href });
    await wait(`typeof window.releaseRoomModel === 'function' && !!document.querySelector('[data-renderer-status="ready"]')`);
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: delay.identifier });
    await evaluate("new Promise(resolve => setTimeout(resolve, 2200))");
    assert.ok(await evaluate(`!!document.querySelector('[data-studio-status=loading]') &&
      !!document.querySelector('[data-loader-count]') && window.loadingSample.exit === 0 && window.loadingSample.values.at(-1) < 100`),
    `The mobile loader waits for ${file} after the portfolio is ready`);
    await evaluate("window.releaseRoomModel()");
    await wait("window.loadingSample.exit > 0");
    assert.equal(await evaluate('document.querySelector("[data-studio-status]").dataset.studioStatus'), "ready");
    await evaluate('scrollTo(0, document.querySelector("[data-record-distance]").offsetTop - innerHeight)');
    await wait('!!document.querySelector("[data-cv-cue]:not([hidden])")');
    await evaluate('document.querySelector("[data-cv-cue]").click()');
    await wait('!!document.querySelector("[data-cabinet-paper]:not([hidden])")');
    await evaluate('document.querySelector("[data-cabinet-paper]").click()');
    await wait(`!!document.querySelector('main[aria-label="CV and contact"]')?.parentElement.matches(':not([hidden]):not([inert])')`);
    assert.ok(await evaluate("window.loadingSample.shelf <= window.loadingSample.exit"), "The record shelf reaches the GPU before the mobile loader closes");
    const late = await evaluate(`performance.getEntriesByType('resource').filter(r => r.name.includes("/glbs/") &&
      r.responseEnd > window.loadingSample.exit).map(r => r.name)`);
    assert.deepEqual(late, [], "The first CV visit needs no more models");
  }
  await send("Page.navigate", { url: "about:blank" });
  await wait("location.href === 'about:blank'");
  return "PASS: held mobile hand and phone models, immediate CV, first and repeat visits, direct studio links, reduced motion, reading during a slow load and entering without speakers or the record cover atlas.";
}
