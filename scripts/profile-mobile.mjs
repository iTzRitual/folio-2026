import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const ready = `document.querySelector('.js-only-app[data-renderer-status="ready"]') &&
  !document.querySelector('[aria-label="Loading portfolio"], [data-loader-count]') &&
  document.querySelector('[data-passage=studio]:not([hidden])') && document.body.style.overflow !== "hidden"`;

const observe = `performance.setResourceTimingBufferSize(2000);
window.milestones = {};
requestAnimationFrame(function tick() {
  const now = performance.now();
  if (document.querySelector('.js-only-app[data-renderer-status="ready"]')) {
    milestones.renderer ??= now;
    if (!document.querySelector('[aria-label="Loading portfolio"], [data-loader-count]')) milestones.uncovered ??= now;
  }
  if (${ready}) milestones.ready ??= now;
  if (!milestones.ready) requestAnimationFrame(tick);
});`;

export async function profileMobile(devtools, base) {
  const folder = process.env.PROFILE_DIR ?? "plans/production-profile/mobile";
  await mkdir(folder, { recursive: true });
  const browser = await devtools.send("Browser.getVersion");
  if (process.argv.includes("--first-trip")) return profileFirstTrip(devtools, base, folder);
  if (process.argv.includes("--motion")) {
    return profileMotion(devtools, base, folder);
  }
  const profiles = process.env.PROFILE_SPEED ? [Number(process.env.PROFILE_SPEED)] : [10, 1.64];
  const cold = Number(process.env.PROFILE_COLD ?? 5);
  const warm = Number(process.env.PROFILE_WARM ?? 3);
  const disabled = process.argv.includes("--no-cache");
  for (const speed of profiles) {
    for (let i = 1; i <= cold; i++) {
      const { browserContextId } = await devtools.send("Target.createBrowserContext");
      try {
        const { targetId } = await devtools.send("Target.createTarget", { url: "about:blank", browserContextId });
        const { sessionId } = await devtools.send("Target.attachToTarget", { targetId, flatten: true });
        const send = (method, params) => devtools.send(method, params, sessionId);
        const evaluate = expression => devtools.evaluate(expression, sessionId);
        const requests = new Map();
        const onMessage = event => {
          const message = JSON.parse(event.data);
          if (message.sessionId !== sessionId || message.method !== "Network.requestWillBeSent") return;
          const { request, initiator } = message.params;
          requests.set(request.url, { type: initiator.type, script: initiator.stack?.callFrames[0]?.url ?? initiator.url });
        };
        devtools.socket.addEventListener("message", onMessage);
        try {
          await send("Page.enable");
          await send("Network.enable");
          await send("Network.setCacheDisabled", { cacheDisabled: disabled });
          await send("Network.emulateNetworkConditions", {
            offline: false, latency: speed === 10 ? 80 : 150, downloadThroughput: speed * 125000, uploadThroughput: 625000,
          });
          await send("Emulation.setTouchEmulationEnabled", { enabled: true });
          await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 });
          await send("Page.addScriptToEvaluateOnNewDocument", { source: observe });
          const wait = async expression => {
            const deadline = Date.now() + 120000;
            do {
              if (await evaluate(expression)) return;
              await delay(25);
            } while (Date.now() < deadline);
            throw new Error(JSON.stringify(await evaluate("[location.href, window.milestones,scrollY,document.body.innerText.slice(0,200)]")));
          };
          for (let repeat = 0; repeat <= (i === cold && !disabled ? warm : 0); repeat++) {
            requests.clear();
            await send("Page.navigate", { url: new URL("/", base).href });
            await wait("window.milestones?.ready");
            await evaluate(`window.heading = document.querySelector('h2[data-reading-section="experience"]');
              window.initialY = heading?.getBoundingClientRect().top;
              milestones.input = performance.now();
              requestAnimationFrame(function check() {
                if (scrollY > 0 && Math.abs(heading?.getBoundingClientRect().top - initialY) > 1) milestones.moved = performance.now();
                else requestAnimationFrame(check);
              }); true`);
            for (const y of [620, 580, 532, 480, null]) {
              await send("Input.dispatchTouchEvent", { type: !y ? "touchEnd" : y === 620 ? "touchStart" : "touchMove", touchPoints: y ? [{ x: 25, y }] : [] });
              await delay(20);
            }
            await wait("milestones.moved || performance.now() - milestones.input > 2000");
            await delay(1400);
            const result = await evaluate(`(() => {
              const canvas = document.querySelector(".workstation-canvas canvas");
              const entries = ["navigation", "resource"].flatMap(type => performance.getEntriesByType(type));
              return { milestones, initialY, y: scrollY, dpr: devicePixelRatio, buffer: [canvas.width,canvas.height],
                paint: performance.getEntriesByType("paint").map(e => [e.name,e.startTime]),
                resources: entries.map(({name,startTime,responseEnd,transferSize,initiatorType}) => ({name,startTime,responseEnd,transferSize,initiatorType})) };
            })()`);
            for (const entry of result.resources) entry.initiator = requests.get(entry.name);
            const bytes = time => result.resources.reduce((sum, e) => sum + (e.responseEnd <= time ? e.transferSize : 0), 0);
            const name = speed + "-" + (disabled ? "disabled-" : repeat ? "warm-" : "cold-") + (repeat || i);
            const sizes = Object.fromEntries(Object.entries(result.milestones).map(([key,time]) => [key, bytes(time)]));
            sizes.audit = bytes(result.milestones.ready + 1400);
            await writeFile(path.join(folder, name + ".json"), JSON.stringify({ browser, speed, disabled, ...result, sizes }, null, 2));
            console.log(name, result.milestones, sizes, result.initialY, result.y);
            if (!result.milestones.moved) throw new Error("No matching movement of the Experience heading after touch");
            await send("Page.navigate", { url: "about:blank" });
            await wait("location.href === 'about:blank'");
          }
        } finally {
          devtools.socket.removeEventListener("message", onMessage);
        }
      } finally {
        await devtools.send("Target.disposeBrowserContext", { browserContextId });
      }
    }
  }
}

function summarize(frames) {
  const values = frames.map(frame => frame.interval).sort((a, b) => a - b);
  const at = p => values[Math.ceil(values.length * p) - 1];
  const above = ms => values.filter(value => value > ms).length;
  return {
    count: values.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1),
    over33Percent: 100 * above(33.3) / values.length, over50: above(50), over100: above(100),
    draws: frames[0]?.draws === undefined ? undefined : frames.reduce((sum, frame) => sum + frame.draws, 0) / frames.length,
  };
}

async function profileMotion(devtools, base, folder) {
  const source = await readFile(new URL("./portfolio-profile-probe.js", import.meta.url), "utf8");
  for (const [width, height] of [[390, 844], [844, 390]]) {
    const { targetId } = await devtools.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await devtools.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (method, params) => devtools.send(method, params, sessionId);
    const evaluate = expression => devtools.evaluate(expression, sessionId);
    await send("Page.enable");
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await send("Emulation.setDeviceMetricsOverride", { width, height, mobile: true, deviceScaleFactor: 2 });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: source + "\n" + observe });
    await send("Page.navigate", { url: new URL("/", base).href });
    const deadline = Date.now() + 90000;
    while (!await evaluate("window.milestones?.ready")) {
      if (Date.now() > deadline) throw new Error("Motion profile could not enter the portfolio");
      await delay(100);
    }
    const result = await evaluate(`(() => {
      const desk = document.querySelector("[data-record-distance]").offsetTop - innerHeight;
      return { environment: __folioProfile.environment(), milestones, desk, bio: desk - innerHeight * 1.75, phases: [] };
    })()`);
    const save = async phase => {
      if (!phase.frames.length || phase.errors.length) throw new Error(JSON.stringify({ name: phase.name, errors: phase.errors }));
      for (const frame of phase.frames) frame.requested = Math.max(0, Math.min(1, (frame.y - result.bio) / (result.desk - result.bio)));
      phase.summary = summarize(phase.frames);
      result.phases.push(phase);
      await writeFile(path.join(folder, "motion-" + width + ".json"), JSON.stringify(result, null, 2));
      console.log(width, phase.name, phase.summary, phase.frames.at(-1)?.y);
    };
    const travel = async (name, from, to, duration) => {
      await evaluate(`scrollTo(0,${from})`);
      await delay(160);
      await save(await evaluate(`new Promise(resolve => {
        __folioProfile.begin("${name}");
        let start;
        requestAnimationFrame(function tick(now) {
          start ??= now;
          const p = Math.min(1, (now - start) / ${duration});
          scrollTo(0, ${from} + p * ${to - from});
          if (p < 1) requestAnimationFrame(tick);
          else requestAnimationFrame(() => resolve(__folioProfile.end()));
        });
      })`));
    };
    for (const round of [1, 2]) {
      await travel("reading-" + round, 0, result.bio, 7000);
      if (round === 1) {
        while (await evaluate("!!document.querySelector('[data-studio-status]:not([data-studio-status=ready])')")) {
          if (Date.now() > deadline) throw new Error("Studio did not finish preparing");
          await delay(50);
        }
        result.studioObserved = await evaluate("performance.now()");
      }
      await travel("reveal-" + round, result.bio, result.desk, 2200);
      await travel("reverse-" + round, result.desk, result.bio, 2200);
    }
    for (const direction of [1, -1]) {
      await evaluate(`scrollTo(0,${direction > 0 ? result.bio : result.desk})`);
      await delay(800);
      await evaluate(`__folioProfile.begin("swipe-${direction}")`);
      for (let i = 0; i <= 8; i++) {
        const y = height * (.5 + direction * (.4 - i / 10));
        await send("Input.dispatchTouchEvent", { type: i ? "touchMove" : "touchStart", touchPoints: [{ x: 26, y }] });
        await delay(16);
      }
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await delay(1800);
      const phase = await evaluate("__folioProfile.end()");
      const last = phase.frames.at(-1)?.y;
      while (phase.frames.length > 1 && phase.frames.at(-2).y === last) phase.frames.pop();
      await save(phase);
    }
    result.route = await evaluate(`performance.getEntriesByType("resource").map(({name,startTime,responseEnd,transferSize}) =>
      ({name,startTime,responseEnd,transferSize}))`);
    await writeFile(path.join(folder, "motion-" + width + ".json"), JSON.stringify(result, null, 2));
    await devtools.send("Target.closeTarget", { targetId });
  }
}

export function firstTrip(route, duration) {
  performance.setResourceTimingBufferSize(2000);
  const frames = [];
  const times = {};
  let desk, bio, last, status, waiting = false;
  function tick(now) {
    const room = document.querySelector("[data-studio-status]");
    if (room?.dataset.studioStatus === "ready") times.studio ??= now;
    const loader = document.querySelector('[aria-label="Loading portfolio"], [data-loader-count]');
    const skull = document.querySelector("[data-passage=studio]:not([hidden])");
    if (times.start === undefined && !loader && skull && document.body.style.overflow !== "hidden" &&
      document.querySelector('.js-only-app[data-renderer-status="ready"]')) {
      times.start = now;
      status = room?.dataset.studioStatus;
      desk = document.querySelector("[data-record-distance]").offsetTop - innerHeight;
      bio = desk - innerHeight * 1.75;
      if (route === "skull") skull.click();
    }
    if (times.start !== undefined) {
      const elapsed = now - times.start;
      const y = scrollY;
      if (last !== undefined) frames.push({ interval: now - last, time: now, y });
      last = now;
      if (route === "scroll") {
        const to = elapsed <= duration ? bio * elapsed / duration
          : bio + (desk - bio) * Math.min(1, (elapsed - duration) / 1000);
        if (times.desk === undefined) scrollTo(0, to);
        if (y >= bio - 1) times.bio ??= now;
        if (y >= desk - 1) times.desk ??= now;
      }
      if (loader || room?.querySelector('[role=status]')?.textContent?.includes("Preparing studio")) waiting = true;
      if (document.querySelector('button[aria-label="Log in to CRT"]:not([hidden]),button[aria-label="Back to desk"]:not([hidden])')) times.controls ??= now;
      if (times.studio && times.controls && (route === "skull" || times.desk) &&
        now - Math.max(times.controls, times.studio, times.desk ?? 0) >= 300) {
        const resources = ["navigation", "resource"].flatMap(type => performance.getEntriesByType(type))
          .map(({name,startTime,responseEnd,transferSize}) => ({name,startTime,responseEnd,transferSize}));
        const bytes = resources.reduce((sum, r) => sum + (r.responseEnd <= times.start ? r.transferSize : 0), 0);
        window.trip = { route, duration, times, status, waiting, frames, desk, bio, bytes, resources };
        return;
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

async function profileFirstTrip(devtools, base, folder) {
  const routes = process.env.PROFILE_ROUTE ? [process.env.PROFILE_ROUTE] : ["scroll", "skull"];
  const duration = Number(process.env.PROFILE_READ_MS ?? 3200);
  if (!Number.isFinite(duration) || duration <= 0 || routes.some(route => !["scroll", "skull"].includes(route))) throw new Error("Invalid first trip settings");
  for (const route of routes) {
    for (const [width, height] of [[390, 844], [844, 390]]) {
      const { browserContextId } = await devtools.send("Target.createBrowserContext");
      try {
        const { targetId } = await devtools.send("Target.createTarget", { url: "about:blank", browserContextId });
        const { sessionId } = await devtools.send("Target.attachToTarget", { targetId, flatten: true });
        const send = (method, params) => devtools.send(method, params, sessionId);
        const evaluate = expression => devtools.evaluate(expression, sessionId);
        await send("Page.enable");
        await send("Network.enable");
        await send("Network.emulateNetworkConditions", {
          offline: false, latency: 80, downloadThroughput: 1250000, uploadThroughput: 625000,
        });
        await send("Emulation.setTouchEmulationEnabled", { enabled: true });
        await send("Emulation.setDeviceMetricsOverride", { width, height, mobile: true, deviceScaleFactor: 2 });
        await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${firstTrip})("${route}", ${duration})` });
        await send("Page.navigate", { url: new URL("/", base).href });
        const deadline = Date.now() + 120000;
        while (!await evaluate("!!window.trip")) {
          if (Date.now() > deadline) throw new Error(JSON.stringify(await evaluate(
            "[scrollY, document.querySelector('[data-studio-status]')?.dataset, document.body.innerText.slice(0,150)]")));
          await delay(250);
        }
        const trip = await evaluate("window.trip");
        const { times, frames } = trip;
        const moving = frames.filter(f => f.time <= (times.desk ?? times.controls));
        const summary = summarize(moving);
        const longest = [...moving].sort((a, b) => b.interval - a.interval).slice(0, 5);
        const name = route + "-" + width;
        console.log(name, times, trip.status, trip.waiting, trip.bytes, summary.p95, summary.max);
        await writeFile(path.join(folder, name + ".json"), JSON.stringify({ ...trip, summary, longest }, null, 2));
      } finally {
        await devtools.send("Target.disposeBrowserContext", { browserContextId });
      }
    }
  }
}
