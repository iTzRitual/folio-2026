import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export async function checkPortfolioBrowser(devtools, sessionId, base, artifactRoot) {
  const evaluate = expression => devtools.evaluate(expression, sessionId);
  const send = (method, params) => devtools.send(method, params, sessionId);
  const waitFor = async (expression, description) => {
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      try {
        const value = await evaluate(expression);
        if (value) return value;
      } catch (error) {
        if (!error.message.includes("Execution context was destroyed") && !error.message.includes("Cannot find context")) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(path.join(artifactRoot, "failure.png"), Buffer.from(data, "base64"));
    console.error(await evaluate(`JSON.stringify({path:location.pathname,scroll:scrollY,focused:{tag:document.activeElement?.tagName,label:document.activeElement?.getAttribute('aria-label')},buttons:[...document.querySelectorAll('button[aria-label]')].map(button=>({label:button.getAttribute('aria-label'),visibility:getComputedStyle(button).visibility,y:button.getBoundingClientRect().y}))})`));
    throw new Error(`Portfolio check timed out: ${description}`);
  };
  const frames = () => evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
  const key = async (key, code, virtualKey) => {
    const text = key === "Enter" ? "\r" : key === " " ? " " : undefined;
    await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, text, windowsVirtualKeyCode: virtualKey });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: virtualKey });
  };
  const resize = async (width, height) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  };
  const screenshot = async name => {
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(path.join(artifactRoot, `${name}.png`), Buffer.from(data, "base64"));
  };
  const returnVisible = `(() => {
    const button = document.querySelector('button[aria-label="Natan Mokrzycki, back to projects"]');
    return button && getComputedStyle(button).visibility !== 'hidden' && button.getBoundingClientRect().height > 0;
  })()`;
  const copyY = () => evaluate("document.querySelector('[data-case-study-copy] p')?.getBoundingClientRect().y");
  const settleCopy = async () => {
    let previous = await copyY();
    assert.ok(Number.isFinite(previous), "Case study copy must have a measurable DOM mirror");
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      await evaluate("new Promise(resolve => setTimeout(resolve, 100))");
      await frames();
      const current = await copyY();
      if (Math.abs(current - previous) < 0.5) return current;
      previous = current;
    }
    throw new Error("Case study reading position did not settle");
  };

  await mkdir(artifactRoot, { recursive: true });
  await send("Page.enable");
  const results = [];
  for (const scenario of [
    { name: "wide-reduced", width: 1600, height: 900, input: "fine", reduced: true },
    { name: "small-fine", width: 1280, height: 800, input: "fine", reduced: false },
    { name: "wide-fine", width: 1440, height: 900, input: "fine", reduced: false },
  ]) {
    await resize(scenario.width, scenario.height);
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: scenario.reduced ? "reduce" : "no-preference" }] });
    const route = new URL(`/lab/regression?fixture=portfolio&input=${scenario.input}`, base);
    const url = route.href;
    await send("Page.navigate", { url });
    await waitFor("document.querySelector('[data-portfolio-fixture]')?.dataset.fontsReady === 'true' && document.querySelectorAll('[data-featured-project]').length === 5", "five featured projects");
    const { layout, transitionDistance } = await evaluate("JSON.parse(document.querySelector('[data-layout-contract]').dataset.layoutContract)");
    const baseY = transitionDistance + layout.sections.projects.headingY;
    const slugs = await evaluate("[...document.querySelectorAll('[data-featured-project]')].map(link => link.dataset.featuredProject)");
    assert.deepEqual(slugs, ["magscan", "galactic-reborn", "folio-2026", "sparkball", "gears-of-war-edits"]);
    const preview = "document.querySelector('[data-project-preview]:not([hidden])')";
    for (const index of [0, 1, 2, 3, 4, 3, 2, 1, 0]) {
      await evaluate(`scrollTo(0, ${Math.round(baseY + layout.projectStage.step * index)})`);
      await waitFor(`${preview}?.dataset.projectPreview === ${JSON.stringify(slugs[index])} &&
        ${preview}.getBoundingClientRect().width > ${layout.projectStage.previewWidth * .8}`, "automatic preview " + index);
      await waitFor("document.querySelector('[data-featured-project][data-active=true]')?.getBoundingClientRect().width > 0", "visible project " + index);
      await frames();
      const bounds = await evaluate(`(() => {
        const film = ${preview};
        const card = film.getBoundingClientRect();
        const active = document.querySelector('[data-featured-project][data-active=true]');
        const row = active.parentElement.getBoundingClientRect();
        const hit = document.elementFromPoint(card.left + card.width / 2, card.top + card.height / 2);
        return [active.dataset.featuredProject, row.right, card.left, row.height, card.width, hit === film];
      })()`);
      assert.equal(bounds[0], slugs[index]);
      assert.ok(bounds[5], "The visible tilted film receives the pointer");
      assert.ok(bounds[1] < bounds[2] && bounds[3] >= 44 && bounds[4] > 300);
    }
    const films = await evaluate("[...document.querySelectorAll('[data-project-film]')].map(link => link.dataset.projectFilm)");
    assert.deepEqual(films, slugs);
    {
      const probe = `(() => {
        const link = document.querySelector('[data-featured-project="magscan"]');
        const rect = link.getBoundingClientRect();
        return [rect.x, document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest("a") === link];
      })()`;
      const [rest] = await evaluate(probe);
      await evaluate(`scrollTo(0, ${Math.round(transitionDistance + layout.sections.projects.headingY * .75)})`);
      await frames();
      await frames();
      const [approach, clickable] = await evaluate(probe);
      assert.ok(clickable, "The projected row follows the screen position");
      assert.ok(Math.abs(approach - rest) < 1, "The project list stays aligned on approach");
      await screenshot(scenario.name + "-approach");
      await evaluate(`scrollTo(0, ${Math.round(baseY)})`);
      await frames();
      await frames();
    }
    if (!scenario.reduced) {
      const pair = await evaluate(`(async () => {
        for (let frame = 0; frame < 60; frame++) {
          scrollTo(0, ${Math.round(baseY + layout.projectStage.step * .5)} + frame % 2);
          await new Promise(requestAnimationFrame);
          const films = [...document.querySelectorAll("[data-project-film]:not([hidden])")];
          if (films.length !== 2) continue;
          const shots = films.map(film => {
            const rect = film.getBoundingClientRect();
            const top = document.elementFromPoint(rect.x + rect.width * .5, rect.y + rect.height * .5);
            return [film.dataset.projectFilm, top === film, film.href];
          });
          if (shots.every(([, hit]) => hit)) return shots;
        }
        return [];
      })()`);
      assert.deepEqual(pair.map(([slug]) => slug), slugs.slice(0, 2), "Each film owns its projected hit area mid-flight");
      assert.notEqual(pair[0][2], pair[1][2]);
      await evaluate(`scrollTo(0, ${Math.round(baseY)})`);
      await waitFor("document.querySelectorAll('[data-project-film]:not([hidden])').length === 1", "resting film");
    }
    const selector = '[data-featured-project="galactic-reborn"]';
    const link = `document.querySelector(${JSON.stringify(selector)})`;
    const point = await evaluate(`(() => {
      const row = ${link}.getBoundingClientRect();
      return { x: row.x + row.width / 2, y: row.y + row.height / 2 };
    })()`);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
    await waitFor(`${preview}?.dataset.projectPreview === 'galactic-reborn'`, "pointer takes priority");
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: scenario.width * .78, y: scenario.height * .5 });
    await frames();
    assert.equal(await evaluate(`${preview}?.dataset.projectPreview`), "galactic-reborn");
    await screenshot(scenario.name + "-projects");
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    await waitFor(`${preview}?.dataset.projectPreview === "magscan"`, "scroll selection returns when leaving the gallery");
    await evaluate(`document.addEventListener("click", event => {
      const item = event.target.closest("a");
      if (!item) return;
      event.preventDefault();
      window.checkedLink = [item.getAttribute("href"), item.target];
    }, { capture: true })`);
    await key("Tab", "Tab", 9);
    await evaluate(`${link}.focus({preventScroll:true})`);
    assert.equal(await evaluate("getComputedStyle(document.activeElement).outlineStyle"), "solid");
    await key("Enter", "Enter", 13);
    assert.deepEqual(await evaluate("window.checkedLink"), [await evaluate(`${link}.href`), "_blank"]);
    await key("Tab", "Tab", 9);
    assert.equal(await evaluate("document.activeElement?.getAttribute('aria-label')"), "Galactic Reborn Litepaper");
    await key("Enter", "Enter", 13);
    assert.deepEqual(await evaluate("window.checkedLink"), [await evaluate(`${link}.nextElementSibling.href`), "_blank"]);
    assert.equal(await evaluate("location.href"), url);
    await evaluate(`document.activeElement.blur();
      history.pushState(null, "", "/projects/galactic-reborn");
      dispatchEvent(new PopStateEvent("popstate"))`);
    await waitFor(returnVisible, "existing project URL");
    const start = await settleCopy();
    const initialCopy = await evaluate("(() => { const rect = document.querySelector('[data-case-study-copy] p').getBoundingClientRect(); return {x:rect.x,y:rect.y,width:rect.width}; })()");
    await screenshot(`${scenario.name}-start`);
    await key("PageDown", "PageDown", 34);
    await frames();
    const firstReading = await copyY();
    const reading = await settleCopy();
    assert.ok(start - reading > scenario.height * 0.5, `${scenario.name}: PageDown did not move the reading position`);
    if (scenario.reduced) {
      assert.ok(Math.abs(firstReading - reading) < 0.5, `Reduced-motion reading continued to move after the page step: ${firstReading} → ${reading}`);
      await screenshot(`${scenario.name}-reading-reduced`);
      await key("End", "End", 35);
      await settleCopy();
      const initialFont = await evaluate("getComputedStyle(document.querySelector('[data-case-study-copy] p')).fontSize");
      await resize(1440, 900);
      await waitFor(`getComputedStyle(document.querySelector('[data-case-study-copy] p')).fontSize !== ${JSON.stringify(initialFont)}`, "resized study reflow");
      const reflow = await settleCopy();
      await key("End", "End", 35);
      const clamped = await settleCopy();
      assert.ok(Math.abs(reflow - clamped) < 2, `Fine-pointer reflow left the reading position outside its limit: ${reflow} → ${clamped}`);
      const wideFont = await evaluate("getComputedStyle(document.querySelector('[data-case-study-copy] p')).fontSize");
      await resize(scenario.width, scenario.height);
      await waitFor(`getComputedStyle(document.querySelector('[data-case-study-copy] p')).fontSize !== ${JSON.stringify(wideFont)}`, "original study reflow");
      await settleCopy();
    }
    await evaluate("history.back()");
    await waitFor(`!${returnVisible} && document.querySelector('[data-case-study-copy]')?.style.visibility === "hidden" && document.documentElement.style.overflow !== "hidden"`, "return to the projects list");
    if (scenario.name === "wide-fine") {
      const deskY = await evaluate("JSON.parse(document.querySelector('[data-layout-contract]').dataset.layoutContract).scrollHeight - innerHeight");
      await evaluate(`window.scrollTo(0, ${deskY})`);
      await waitFor(`!!document.querySelector('.workstation-html-overlay-hidden') && Math.abs(scrollY - ${deskY}) < 1`, "workstation reveal");
      await screenshot("workstation-before-history");
      const history = await send("Page.getNavigationHistory");
      const forward = history.entries[history.currentIndex + 1];
      assert.ok(forward?.url.includes("/projects/"), "The study entry must remain available through browser history");
      await send("Page.navigateToHistoryEntry", { entryId: forward.id });
      await waitFor(returnVisible, "history study entry from workstation");
      await waitFor("getComputedStyle(document.querySelector('[data-case-study-copy]')).display !== 'none' && !document.querySelector('[data-case-study-copy]').closest('.workstation-html-overlay-hidden')", "study DOM ownership");
      await settleCopy();
      const restoredCopy = await evaluate("(() => { const rect = document.querySelector('[data-case-study-copy] p').getBoundingClientRect(); return {x:rect.x,y:rect.y,width:rect.width}; })()");
      for (const axis of ["x", "y", "width"]) assert.ok(Math.abs(restoredCopy[axis] - initialCopy[axis]) < 2, `History handoff changed the study projection on ${axis}: ${initialCopy[axis]} → ${restoredCopy[axis]}`);
      assert.equal(await evaluate("!!document.querySelector('.workstation-html-overlay-hidden')"), false);
      await screenshot("study-after-workstation-history");
      const historyScroll = await evaluate("scrollY");
      await key("Escape", "Escape", 27);
      await waitFor(`(() => {
        const atWorkstation = scrollY >= ${deskY} - 1;
        const ownerVisible = atWorkstation
          ? !!document.querySelector('.workstation-html-overlay-hidden')
          : getComputedStyle(document.querySelector(${JSON.stringify(selector)})).visibility !== 'hidden' && !document.querySelector(${JSON.stringify(selector)}).closest('.workstation-html-overlay-hidden');
        return ${returnVisible} === false && ownerVisible;
      })()`, "scroll owner restored after history study close");
      assert.ok(Math.abs(await evaluate("scrollY") - historyScroll) < 1, "Closing a history study must preserve the browser-restored reading position");
    }
    results.push(`PASS: ${scenario.name} native keyboard actions, reading, visible focus and project link${scenario.reduced ? "; reduced-motion reading and fine reflow clamp" : scenario.name === "wide-fine" ? "; workstation history handoff and preserved browser scroll" : ""}`);
  }
  await send("Emulation.clearDeviceMetricsOverride");
  await send("Emulation.setEmulatedMedia", { features: [] });
  return results;
}
