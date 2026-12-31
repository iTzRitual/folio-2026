import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

function observeLoop(record) {
  let time = performance.now();
  if (record) performance.now = () => time;
  const next = () => new Promise(resolve => requestAnimationFrame(resolve));
  const controls = document.querySelector("[data-loop-controls]");
  const range = controls.querySelector("input");
  const paper = document.querySelector('main[aria-label="CV and contact"]').parentElement;
  const style = document.createElement("style");
  style.textContent = "[data-loop-controls], nextjs-portal { visibility:hidden !important }";
  document.head.append(style);
  const change = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  const canvas = document.querySelector(".js-only-app canvas");
  const gl = canvas.getContext("webgl2");
  const test = document.createElement("canvas");
  test.width = 48;
  test.height = 27;
  const context = test.getContext("2d", { willReadFrequently: true });
  const image = withInk => {
    context.drawImage(canvas, 0, 0, test.width, test.height);
    const pixels = context.getImageData(0, 0, test.width, test.height).data;
    const luminance = [];
    for (let i = 0; i < pixels.length; i += 4) luminance.push((pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3);
    return {
      data: withInk ? null : canvas.toDataURL("image/jpeg", 0.96).split(",")[1],
      range: Math.max(...luminance) - Math.min(...luminance),
      error: gl.getError(),
      y: scrollY,
      top: paper.getBoundingClientRect().top,
      held: !paper.hidden && paper.inert,
      mask: getComputedStyle(paper.querySelector("[data-cv-document]").parentElement).maskImage,
    };
  };
  const advance = () => { time += 1000 / 30; };
  window.loopTest = {
    advance,
    async select(index) {
      const buttons = controls.querySelectorAll("button[aria-label^='" + index + ".']");
      if (buttons.length !== 1) throw Error("Missing variant " + index);
      buttons[0].click();
      controls.querySelector("button[title='Wróć do CV']").click();
      await next();
      await next();
      await next();
      return buttons[0].getAttribute("aria-pressed") === "true";
    },
    async sample(p, withInk = false) {
      advance();
      change.call(range, Math.round(p * 1000));
      range.dispatchEvent(new Event("input", { bubbles: true }));
      await next();
      if (!record || p < .26) await next();
      return image(withInk);
    }
  };
}

export async function checkLoopBrowser(devtools, sessionId, url, directory) {
  const send = (method, params) => devtools.send(method, params, sessionId);
  const evaluate = expression => devtools.evaluate(expression, sessionId);
  const wait = async expression => {
    const end = Date.now() + 120000;
    do {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 120));
    } while (Date.now() < end);
    throw Error("Timed out waiting for " + expression);
  };
  await mkdir(directory, { recursive: true });
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, mobile: false, deviceScaleFactor: 1 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await send("Page.navigate", { url });
  const paper = `document.querySelector('main[aria-label="CV and contact"]').parentElement`;
  const activeCV = `!${paper}.hidden && !${paper}.inert && !!${paper}.querySelector('a[download]') && ${paper}.querySelector('img')?.naturalWidth > 0 && ${paper}.style.getPropertyValue('--projection').startsWith('matrix(')`;
  const actions = `${paper}.querySelector('a[download]').parentElement`;
  const wheel = deltaY => send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 120, y: 120, deltaX: 0, deltaY });
  const touch = (type, y) => send("Input.dispatchTouchEvent", { type, touchPoints: y ? [{ x: 90, y }] : [] });
  if (new URL(url).pathname === "/") {
    await wait("document.querySelector('.js-only-app')?.dataset.rendererStatus === 'ready' && !document.querySelector('[data-loader-count]') && document.fonts.status === 'loaded'");
    assert.equal(await evaluate("!!document.querySelector('[data-loop-controls]')"), false);
    assert.equal(await evaluate("scrollY"), 0);
    const hint = "document.querySelector('[role=tooltip][data-open]')";
    const skull = "document.querySelector('[data-passage=studio]:not([hidden])')";
    await wait(`!!${skull}`);
    const aim = await evaluate(`(() => {
      const { x, y, width, height } = ${skull}.getBoundingClientRect();
      return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
    })()`);
    for (const offset of [-12, 0]) {
      const x = aim.x + offset, y = aim.y + offset;
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await wait(`${hint}?.innerText === '[ HOLD TO ENTER ]'`);
      const rect = await evaluate(`${hint}.getBoundingClientRect().toJSON()`);
      assert.ok(Math.abs(rect.x + rect.width / 2 - x) <= 1 && rect.y === y + 20, "Hold cue must follow the pointer");
    }
    assert.ok(await evaluate(`(() => {
      const label = ${hint}.querySelector('[data-fill]');
      const fill = getComputedStyle(label, '::after');
      return label.dataset.fill === label.textContent && label.textContent.trim().startsWith('[')
        && label.textContent.trim().endsWith(']') && fill.inset === '0px' && fill.padding === getComputedStyle(label).padding;
    })()`), "Hold progress must cover the entire tooltip including brackets and padding");
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...aim, button: "left", clickCount: 1 });
    await wait(`Number(${hint}?.querySelector('[data-fill]')?.style.getPropertyValue('--charge')) > 0`);
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...aim, button: "left", clickCount: 1 });
    await wait(`${skull}?.dataset.state === 'rest' && ${skull}.dataset.charge === '0'`);
    assert.equal(await evaluate("scrollY"), 0);
    const mask = `getComputedStyle(${paper}.querySelector('[data-cv-document]').parentElement).maskImage`;
    const limit = await evaluate("document.documentElement.scrollHeight - innerHeight");
    const deskPosition = "(document.querySelector('[data-record-distance]').offsetTop - innerHeight)";
    const desk = await evaluate(deskPosition);
    const contact = await evaluate("document.querySelector('[data-loop-distance]').offsetTop - innerHeight");
    const middle = Math.round(contact + (limit - contact) * .6);
    const at = y => wait(`Math.abs(scrollY - ${y}) <= 1`);
    const capture = async name => {
      const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 97 });
      await writeFile(path.join(directory, `site-${name}.jpg`), Buffer.from(data, "base64"));
    };
    await wheel(limit);
    await at(desk);
    const tv = `document.querySelector('[data-scene-action="Use TV"]:not([hidden])')`;
    const leave = `document.querySelector('button[aria-label="Back to desk"]:not([hidden])')`;
    await wait(`!!${tv} && !document.documentElement.classList.contains("lenis-scrolling")`);
    const center = await evaluate(`(() => {
      const { x, y, width, height } = ${tv}.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    })()`);
    const press = async (key, windowsVirtualKeyCode) => {
      for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode });
      }
    };
    const escape = () => press("Escape", 27);
    assert.ok(await evaluate(`(() => {
      const host = ${tv}.closest(".workstation-control-overlay").parentElement;
      const title = host.querySelector("[data-hero-title]");
      if (!title || title.getClientRects().length) return false;
      const late = title.cloneNode(true);
      late.style.cssText = "position:fixed;inset:0;pointer-events:auto;z-index:16777210";
      host.append(late);
      const hidden = getComputedStyle(late).display === "none";
      const hit = document.elementFromPoint(${center.x}, ${center.y});
      late.remove();
      return hidden && hit === ${tv};
    })()`), "Text mirrors mounted after the reveal cannot intercept desk clicks");
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...center });
    await wait(`${hint}?.innerText === '[ USE TV ]'`);
    assert.equal(await evaluate(`!!${hint}.querySelector('[data-fill]')`), false);
    await capture("use-tv");
    await escape();
    await wait(`!${hint}`);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: center.x + 3, y: center.y });
    await wait(`${hint}?.innerText === '[ USE TV ]'`);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", { type, ...center, button: "left", clickCount: 1 });
    }
    await wait(`!!${leave} && !${tv} && !${hint}`);
    await press("Tab", 9);
    await wait("document.activeElement?.dataset.dockApp === 'finder'");
    await escape();
    await wait(`!!${tv} && !${leave}`);
    await wait(`document.activeElement === ${tv}`);
    assert.ok(Math.abs(await evaluate("scrollY") - desk) <= 1, "TV focus is independent of page scroll");
    const tapScene = async (label, selector = `[data-scene-action="${label}"]`) => {
      const target = `[...document.querySelectorAll('button${selector}:not([hidden])')].at(-1)`;
      await wait(`!!${target}`);
      const point = await evaluate(`(() => {
        const el = ${target};
        const box = el.getBoundingClientRect();
        const x = box.left + box.width / 2, y = box.top + box.height / 2;
        if (document.elementFromPoint(x, y) === el) return { x, y };
      })()`);
      assert.ok(point, `${label} must be reachable at its projected position`);
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await tapScene("Use controls");
    await wait(`!!${leave} && !${tv} && !!document.querySelector('button[aria-pressed="true"]')`);
    await escape();
    await wait(`!!${tv} && !${leave}`);
    await tapScene("View music cabinet", '[data-cv-cue="c"]');
    await tapScene("View my CV", "[data-cabinet-paper]");
    await at(contact);
    await wait(activeCV);
    await tapScene("Back to desk", "[data-desk-cue]");
    await at(desk);
    await wait(`!!${tv}`);
    await send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1380, mobile: false, deviceScaleFactor: 1 });
    await wait(`${deskPosition} > ${limit} && Math.abs(scrollY - ${deskPosition}) <= 1 && !!${tv}`);
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, mobile: false, deviceScaleFactor: 1 });
    await wait(`${deskPosition} === ${desk} && Math.abs(scrollY - ${desk}) <= 1 && !!${tv}`);
    await wheel(-Math.round((contact - desk) * .23));
    await wait(`scrollY < ${desk - 20}`);
    await at(desk);
    await wheel(Math.round((contact - desk) * .17));
    await wait(`scrollY > ${desk + 20}`);
    await at(desk);
    await wheel(contact - desk);
    await new Promise(resolve => setTimeout(resolve, 165));
    await wheel(middle - contact);
    const liftFrames = await evaluate(`(async () => {
      const sheet = ${paper};
      const end = performance.now() + 15000;
      let frames = 0;
      while (scrollY < ${middle - 1} && performance.now() < end) {
        await new Promise(requestAnimationFrame);
        if (sheet.hidden) continue;
        if (sheet.style.getPropertyValue('--projection').startsWith('matrix3d(')) frames++;
        if (sheet.style.getPropertyValue('--presence') >= .5) return frames;
      }
      return 0;
    })()`);
    assert.ok(liftFrames >= 5, "A fast second wheel must show the moving sheet and the raised CV before the wave");
    await at(middle);
    await wheel(desk - middle);
    await at(desk);
    await wait(`${paper}.hidden`);
    await wheel(limit);
    await at(contact);
    await wait(activeCV);
    assert.equal(await evaluate(mask), "none");
    await capture("cv");
    const checkActions = async () => {
      assert.equal(await evaluate(`getComputedStyle(${actions}).opacity`), "1");
      assert.equal(await evaluate(`${actions}.querySelector('a').pathname`), "/cv/natan-mokrzycki.pdf");
      assert.equal(await evaluate(`${actions}.querySelector('button[data-copied]').textContent`), "n.mokrzycki@icloud.com");
      assert.ok(await evaluate(`[...${actions}.querySelectorAll(":scope > :is(a, button)")].every(el => {
        const r = el.getBoundingClientRect();
        return r.left > ${paper}.getBoundingClientRect().right && r.right <= innerWidth &&
          el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      })`), "The floating controls stay beside the page and receive pointer events");
    };
    await checkActions();
    await wheel(middle - contact);
    await at(middle);
    await wait(`${paper}.inert && !${paper}.hidden && ${mask} !== 'none'`);
    assert.match(await evaluate(mask), /^linear-gradient/, "The wave crosses the raised CV");
    assert.equal(await evaluate(`getComputedStyle(${actions}).opacity`), "0");
    await capture("wave");
    const atHero = async () => {
      await wait('scrollY === 0 && !document.documentElement.classList.contains("lenis-scrolling")');
      await wait("document.querySelector('[data-hero-title]')?.getClientRects().length > 0");
      await wait(`${paper}.hidden && ${skull} && document.elementFromPoint(${aim.x}, ${aim.y}) === ${skull}`);
    };
    await wheel(limit - middle + 75);
    await atHero();
    await wheel(middle - limit);
    await at(middle);
    await wheel(limit - middle + 190);
    await at(190);
    await wheel(-285);
    await atHero();
    await wheel(middle - limit);
    await at(middle);
    await wait(`!${paper}.hidden && ${mask}.startsWith('linear-gradient')`);
    await wheel(contact - middle);
    await at(contact);
    await wait(activeCV);
    assert.equal(await evaluate(mask), "none");
    await checkActions();
    const expectReturn = async input => {
      await wait(`scrollY < ${desk + 2}`);
      await wait('!document.documentElement.classList.contains("lenis-scrolling")');
      const y = await evaluate("scrollY");
      assert.ok(Math.abs(y - desk) <= 1, `${input} from the CV stopped at ${y}, expected the desk at ${desk}`);
      await wait(`!!${tv} && ${paper}.hidden`);
    };
    await wheel(desk - contact - 200);
    await wait(`scrollY < ${desk + 16}`);
    for (const delta of [-460, -310, -190, -125, -92, -54, -32, -19, -10, -5, -2]) await wheel(delta);
    await expectReturn("Wheel momentum");
    await capture("desk-return");
    await wheel(-920);
    await wait(`scrollY < ${desk - 500}`);
    await wheel(limit);
    await at(desk);
    await wheel(limit);
    await at(contact);
    await wait(activeCV);
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    const swipe = async () => {
      await touch("touchStart", 65);
      for (const y of [165, 295, 450, 640]) {
        await touch("touchMove", y);
        await evaluate("new Promise(requestAnimationFrame)");
      }
      await touch("touchEnd");
    };
    await swipe();
    await expectReturn("A swipe");
    await swipe();
    await wait(`scrollY < ${desk - 200}`);
    await send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await press("End", 35);
    await wait(activeCV);
    const pageUp = (type, autoRepeat = false) => send("Input.dispatchKeyEvent", {
      type, key: "PageUp", code: "PageUp", windowsVirtualKeyCode: 33, autoRepeat,
    });
    await pageUp("keyDown");
    for (let i = 0; i < 4; i++) {
      await new Promise(resolve => setTimeout(resolve, 150));
      await pageUp("keyDown", true);
    }
    await expectReturn("Holding Page Up");
    await pageUp("keyDown", true);
    await pageUp("keyUp");
    await new Promise(resolve => setTimeout(resolve, 300));
    await at(desk);
    await press("PageUp", 33);
    await wait(`scrollY < ${desk - 200}`);
    await press("End", 35);
    await wait(activeCV);
    await press("PageUp", 33);
    await at(desk);
    const interrupted = await evaluate(`(() => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
      const end = scrollY;
      window.scrollBy({ top: -innerHeight / 10, behavior: "instant" });
      return { end, y: scrollY };
    })()`);
    assert.ok(Math.abs(interrupted.end - contact) <= 1 && interrupted.y < contact - 1, "A final native scroll can trail the End key");
    await at(contact);
    await wait(activeCV);
    assert.ok(await evaluate(`(() => {
      const target = document.querySelector('[data-passage=studio]');
      if (!target?.closest('[inert]')) return false;
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true }));
      return scrollY === 0 && !target.closest('[inert]');
    })()`), "Returning from the CV releases the hero in the same frame");
    await atHero();
    await press("End", 35);
    await at(contact);
    await wait(activeCV);
    assert.equal(await evaluate("document.querySelector('.js-only-app canvas').getContext('webgl2').getError()"), 0);
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await wait(`!document.querySelector('[data-loop-distance]') && ${activeCV}`);
    await checkActions();
    return "PASS: wheel, touch and keyboard gestures stop at the workstation, the page wraps through the CV and contact stays usable with reduced motion.";
  }
  await wait("!!document.querySelector('[data-loop-controls]') && scrollY > 0 && document.fonts.status === 'loaded'");
  if (process.env.LOOP_FRAMES) await new Promise(resolve => setTimeout(resolve, 4500));
  await evaluate(`(${observeLoop.toString()})(${Boolean(process.env.LOOP_FRAMES)})`);
  const limit = await evaluate("document.documentElement.scrollHeight - innerHeight");
  const boundaries = await evaluate(`(() => {
    const travel = document.querySelector('[data-record-distance]');
    const desk = travel.offsetTop - innerHeight;
    return { desk, contact: desk + travel.offsetHeight };
  })()`);
  const waitForControls = () => wait(`(window.loopTest.advance(), ${activeCV})`);
  await waitForControls();
  if (!process.env.LOOP_FRAMES) {
    const compare = "document.querySelector('[aria-label=\"Porównaj trzy wersje Dryfu\"]')";
    await evaluate(`${compare}.click()`);
    await wait(`${compare}.getAttribute('aria-pressed') === 'true'`);
    await wait(`${compare}.getAttribute('aria-pressed') === 'false'`);
    assert.equal(await evaluate("location.hash"), "#drift-vinyl", "Comparison plays through the third drift");
    assert.equal(await evaluate("scrollY"), 0, "Comparison finishes at the hero");
  }
  const count = Number(process.env.LOOP_FRAMES ?? 6);
  const drifts = [1, "B", "C"];
  const variants = process.env.LOOP_DRIFTS ? drifts : [...drifts, 2, 3, 4, 5, 6, 7];
  for (const index of variants) {
    assert(await evaluate(`window.loopTest.select(${JSON.stringify(index)})`));
    await waitForControls();
    const start = Date.now();
    let previous = 0;
    let initialTop = 0;
    for (let i = 0; i <= count; i++) {
      const withInk = drifts.includes(index) || i / count < .26;
      const { data, range, error, y, top, held, mask } = await evaluate(`window.loopTest.sample(${i / count}, ${withInk})`);
      assert.equal(error, 0, "WebGL must render without errors");
      assert.ok(range > 8, `Variant ${index}, frame ${i} must have visible contrast (${range})`);
      if (i === count) assert.equal(y, 0, "The loop ends at the original hero");
      else assert.ok(y > previous && y < limit, "Each scrub step advances along the loop");
      previous = y;
      if (!i) {
        assert.ok(y >= boundaries.contact, "The loop starts after the CV");
        assert.equal(mask, "none", "All ink is visible on the interactive CV");
        initialTop = top;
      }
      if (drifts.includes(index) && i > 0 && i < count) {
        assert.ok(held && top <= initialTop + 1, "The hand keeps the CV up while the wave replaces the scene");
        if (i / count >= .5) assert.match(mask, index === "C" ? /^radial-gradient/ : /^linear-gradient/);
      }
      const frame = withInk
        ? (await send("Page.captureScreenshot", { format: "jpeg", quality: 97 })).data
        : data;
      await writeFile(path.join(directory, `${index}-${String(i).padStart(3, "0")}.jpg`), Buffer.from(frame, "base64"));
    }
    console.log(`PASS: variant ${index}, ${count + 1} WebGL frames in ${Date.now() - start}ms`);
  }
  if (process.env.LOOP_FRAMES) await evaluate("delete performance.now");
  await wheel(-300);
  await wait(`Math.abs(scrollY - ${limit - 300}) <= 1`);
  await wheel(375);
  await wait("Math.abs(scrollY - 75) <= 1");
  await wheel(limit);
  await wait(`Math.abs(scrollY - ${boundaries.desk}) <= 1`);
  await wheel(limit);
  await wait(`Math.abs(scrollY - ${boundaries.contact}) <= 1`);
  await wait(activeCV);
  assert.equal(await evaluate(`getComputedStyle(${actions}).opacity`), "1", "Looping restores the contact actions");
  await wheel(limit - boundaries.contact + 75);
  await wait("Math.abs(scrollY - 75) <= 1");
  assert.equal(await evaluate("document.querySelector('.js-only-app').dataset.rendererStatus"), "ready");
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  await wait(`innerWidth === 390 && ${activeCV}`);
  assert.ok(await evaluate("document.querySelector('[data-loop-controls]').scrollWidth < innerWidth"));
  for (const index of [...drifts, 6, 7]) {
    assert.ok(await evaluate(`window.loopTest.select(${JSON.stringify(index)})`));
    const { data, range, error, held, mask } = await evaluate(`window.loopTest.sample(${index === 6 ? 0.32 : 0.5})`);
    assert.equal(error, 0);
    assert.ok(range > 8);
    if (drifts.includes(index)) {
      assert.ok(held);
      assert.notEqual(mask, "none");
    }
    const mobile = drifts.includes(index) ? (await send("Page.captureScreenshot", { format: "jpeg", quality: 97 })).data : data;
    await writeFile(path.join(directory, `mobile-${index}.jpg`), Buffer.from(mobile, "base64"));
  }
  await evaluate("window.loopTest.sample(1)");
  await touch("touchStart", 210);
  for (let y = 230; y <= 450; y += 20) await touch("touchMove", y);
  await touch("touchEnd");
  await wait("scrollY > document.documentElement.scrollHeight / 2");
  return "PASS: three drift paths with the CV held, desk and contact stops, repeated wheel wraps in both directions, narrow framing and reverse touch scroll.";
}
