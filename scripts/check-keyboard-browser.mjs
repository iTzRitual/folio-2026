import assert from "node:assert/strict";

const codes = { Tab: 9, Enter: 13, Escape: 27, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, p: 80 };
const summary = ".section-navigation summary";
const screen = '[data-scene-item="screen"]';
const reader = "[data-cv-document]";
const passage = '[data-passage="studio"]';
const icon = id => `[data-dock-app="${id}"]`;
const section = key => `[data-reading-section="${key}"]`;
const projectSlugs = ["magscan", "galactic-reborn", "folio-2026", "sparkball", "gears-of-war-edits"];
const project = i => `[data-project-index="${i}"][data-featured-project="${projectSlugs[i]}"]`;
const skill = i => `${section("skills")} button[aria-keyshortcuts="${i}"]`;

function observeSignature() {
  const dialog = document.querySelector("dialog[data-post]");
  const logo = document.querySelector("[data-hero-title]:not([hidden])");
  const menu = dialog.querySelector("[data-post-index]");
  const start = logo.getBoundingClientRect().width;
  const samples = [];
  const deadline = performance.now() + 8000;
  return new Promise(resolve => {
    function sample() {
      if (dialog.open) {
        const opacity = getComputedStyle(menu).opacity * getComputedStyle(menu.parentElement).opacity;
        const width = logo.getBoundingClientRect().width;
        samples.push({ width, opacity, ink: Number(dialog.style.getPropertyValue("--ink")) });
      }
      if ((dialog.open && dialog.dataset.state === "reading") || performance.now() >= deadline) {
        resolve({ start, samples });
      } else requestAnimationFrame(sample);
    }
    sample();
  });
}

export async function checkKeyboardBrowser(devtools, sessionId, base) {
  const send = (method, params) => devtools.send(method, params, sessionId);
  const evaluate = expression => devtools.evaluate(expression, sessionId);
  const wait = async (condition, name, timeout = 12000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await evaluate(`Boolean(${condition})`)) return;
      await new Promise(resolve => setTimeout(resolve, 75));
    }
    const focus = await evaluate("document.activeElement?.outerHTML.slice(0, 320)");
    throw new Error(`Expected ${name}, found ${focus} at scroll Y ${await evaluate("scrollY")}`);
  };
  const key = async (key, shift = false) => {
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", {
        type, key, code: key.length === 1 ? "Key" + key.toUpperCase() : key, modifiers: shift ? 8 : 0,
        windowsVirtualKeyCode: codes[key], nativeVirtualKeyCode: codes[key],
        text: type === "keyDown" && key === "Enter" ? "\r" : "",
      });
    }
  };
  const focus = async selector => {
    await wait(`(() => {
      const node = document.activeElement;
      const canvas = document.querySelector(".workstation-canvas");
      if (!node?.matches(${JSON.stringify(selector)}) || !node.matches(":focus-visible") ||
          node.closest("[inert], [hidden], [data-folded]") || !canvas) return false;
      const r = node.getBoundingClientRect();
      if (node.dataset.projectIndex && node.dataset.active !== "true") return false;
      return r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 &&
        r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 &&
        Math.abs(canvas.getBoundingClientRect().top) < 1 && canvas.parentElement.scrollTop === 0;
    })()`, selector);
  };
  const press = async (name, selector, reverse) => {
    await key(name, reverse);
    await focus(selector);
  };

  await send("Page.enable");
  await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: ["https://embed.music.apple.com/*"] });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  for (const mobile of [false, true]) {
    const size = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    await send("Page.navigate", { url: "about:blank" });
    await send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1, mobile });
    await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: mobile ? "reduce" : "no-preference" }],
    });
    await send("Page.navigate", { url: new URL("/", base).href });
    await wait(`document.querySelector('.js-only-app[data-renderer-status="ready"]') &&
      !document.querySelector('[data-loader-count]') &&
      document.querySelector('${passage}:not([hidden])')`, "the interactive portfolio", 90000);
    assert.equal(await evaluate("document.querySelectorAll('.js-only-app main h2[data-reading-section]').length"), 7);
    await press("Tab", summary);
    await press("Enter", "details[open] summary");
    await press("Tab", "details[open] button");
    await press("Escape", summary);

    const employers = [
      ["Nowa Łukasz Walter", "https://walter.pl/"],
      ["micro1", "https://www.micro1.ai/"],
      ["Medical", "https://liceum.klodzko.pl/"],
    ];
    for (const selector of [`.js-only-app h3 > a${section("experience")}`, ".no-js-fallback h4 a"]) {
      const links = await evaluate(`[...document.querySelectorAll('${selector}')].map(a => [a.textContent, a.href, a.target])`);
      assert.deepEqual(links, employers.map(([name, href]) => [name, href, "_blank"]));
    }
    const order = [
      summary, '[aria-label="Light"]', '[aria-label="Dark"]', '[aria-label="Contact"]', passage,
      ...employers.map(([, href]) => `a${section("experience")}[href="${href}"]`),
      ...projectSlugs.map((_, i) => project(i)), section("achievements"),
      ...Array.from({ length: 7 }, (_, i) => skill(i + 1)),
      section("education") + '[href$="Creative-Media.pdf"]', section("education") + '[aria-label^="Appendix A"]',
      section("education") + '[href$="Computer-Science.pdf"]', ...Array(5).fill(section("courses")), "[data-enter-desk]",
    ];
    for (const selector of order.slice(1)) {
      await press("Tab", selector);
      if (selector === order[1] && !mobile) await press("Enter", selector + '[aria-pressed="true"]');
    }
    const studio = [
      "[data-enter-desk]", screen,
      ...(mobile ? [] : ['[data-scene-item="panel"]', '[data-scene-item="keyboard"]', '[data-scene-item="player"]']),
      '[data-scene-item="deck"]', "[data-cv-cue]", "[data-studio-return]",
      mobile ? "[data-shelf-link]" : '[data-scene-item="sleeve"]',
      ...(mobile ? [] : ["[data-desk-rack]"]),
      "[data-cabinet-paper]", "[data-cabinet-platter]", "[data-desk-cue]", "[data-side-cover]", "[data-cabinet-rack]",
      reader,
    ];
    for (const selector of studio.slice(1)) await press("Tab", selector);
    for (const selector of studio.slice(0, -1).reverse()) await press("Tab", selector, true);
    for (const selector of order.slice(0, -1).reverse()) await press("Tab", selector, true);
    await press("Enter", "details[open] summary");
    await press("Tab", "details[open] button");
    await press("Tab", "details[open] button");
    await press("Enter", "h2" + section("projects"));
    await press("Tab", project(0));
    await press(mobile ? "ArrowDown" : "ArrowRight", project(1));
    await press(mobile ? "ArrowDown" : "ArrowRight", project(2));
    await key("Enter");
    const article = 'dialog[data-post][open][data-state="reading"]';
    await wait(`document.querySelector('${article} [data-post-title]') && location.pathname === "/projects/folio-2026"`, "Folio 2026 reader");
    assert.ok(await evaluate(`!!document.querySelector('${article}[data-reader="H"][data-reveal="block"] [data-post-index]')`), "project index and line masks are enabled by default");
    if (mobile) {
      assert.equal(await evaluate(`document.querySelector('${article} [data-printed]')`), null);
    } else {
      await wait(`document.querySelector('${article} [data-post-title][data-printed]')`, "WebGL story");
    }
    await press("Tab", article + " [data-post-mast] span:first-child > button");
    await press("Tab", article + " [data-post-mast] span:last-child > button");
    await press("Tab", article + ' [data-post-mast] a[href^="mailto:"]');
    await press("Tab", article + " [data-post-signature]");
    await press("Escape", project(2));
    await wait(`!document.querySelector('dialog[data-post] [data-printed]') && location.pathname === "/"`, "released article");
    const original = await evaluate("location.href");
    const effect = mobile ? "quote" : "1";
    await evaluate(`history.replaceState(history.state, "", "?reader=H&reveal=${effect}")`);
    const [{ start, samples }] = await Promise.all([evaluate(`(${observeSignature})()`), key("Enter")]);
    const final = samples.at(-1);
    assert.equal(final?.opacity, 1, "project index is visible when reading starts");
    if (mobile) {
      assert.ok(samples.every(({ width }) => width === start), "reduced motion keeps the WebGL name still");
    } else {
      const overlap = samples.some(({ width, opacity, ink }) =>
        width < start && width > final.width && opacity > 0 && opacity < 1 && ink === 0);
      assert.ok(overlap, "the index enters during the name transition, before article text");
    }
    const indexed = article + `[data-reader="H"][data-reveal="${mobile ? "quote" : "block"}"]`;
    const projectButton = slug => `${indexed} [data-post-index] button[data-project="${slug}"]`;
    await wait(`document.querySelector('${projectButton("folio-2026")}[aria-current="page"]')`, "active project in the index");
    const layout = await evaluate(`(() => {
      const dialog = document.querySelector('${indexed}');
      const box = attr => dialog.querySelector('[data-post-' + attr + ']').getBoundingClientRect();
      const name = box('name'), screen = box('screen'), index = box('index'), back = box('signature');
      const arrow = dialog.querySelector('[data-post-signature] span svg').getBoundingClientRect();
      const aligned = arrow.width > 0 && arrow.right < name.left &&
        Math.abs(arrow.top + arrow.height / 2 - name.top - name.height / 2) < 1;
      return { top: screen.top - name.top, left: screen.left - name.right, gap: screen.top - index.bottom,
        aligned, separate: back.bottom <= index.top + .1 };
    })()`);
    assert.ok(layout.aligned && layout.separate, "back chevron shares the name line and clears the project list");
    if (mobile) assert.ok(layout.gap > 0);
    else assert.ok(layout.left > 0 && Math.abs(layout.top) < 10);
    await evaluate(`document.querySelector('${indexed} [data-post-signature]').focus({ preventScroll: true })`);
    await press("Tab", projectButton("magscan"));
    await press("Enter", projectButton("magscan") + '[aria-current="page"]');
    await wait(`document.querySelector('${indexed} [data-post-title]')?.textContent === "MagScan"`, "MagScan preview");
    await press("Tab", projectButton("galactic-reborn"));
    await press("Tab", projectButton("folio-2026"));
    await press("Enter", projectButton("folio-2026") + '[aria-current="page"]');
    await wait(`document.querySelector('${indexed} article section')`, "restored article");
    await press("Escape", project(2));
    await evaluate(`history.replaceState(history.state, "", ${JSON.stringify(original)})`);
    await press(mobile ? "ArrowUp" : "ArrowLeft", project(1));
    await press(mobile ? "ArrowUp" : "ArrowLeft", project(0));
    await press("End", reader);
    await evaluate("document.querySelector('[data-cv-pages] [data-page]').focus({ preventScroll: true })");
    for (const [key, index] of [["End", 2], ["ArrowLeft", 1], ["Home", 0]]) {
      await press(key, `[data-cv-pages] [data-page="${index}"][aria-current="page"]`);
      assert.equal(await evaluate("document.querySelector('[data-cv-document]').hash"), index ? "#page=" + (index + 1) : "");
    }
    await evaluate("document.querySelector('[data-cv-pages] [aria-keyshortcuts=ArrowRight]').focus({ preventScroll: true })");
    await press("Enter", '[data-cv-pages] [aria-keyshortcuts=ArrowRight]');
    await press("Enter", '[data-cv-pages] [data-page="2"][aria-current="page"]');
    await press("Home", '[data-cv-pages] [data-page="0"][aria-current="page"]');
    await evaluate("document.querySelector('[data-cv-document]').focus({ preventScroll: true })");
    await press("Tab", "[data-cabinet-rack]", true);
    await press("Enter", 'dialog[data-collection][data-phase="open"]');
    await press("Enter", "dialog[data-collection][data-zoom]");
    await press("p", '[aria-controls="deck-album"][aria-expanded="true"]');
    for (const expanded of [true, false]) {
      const toggle = `[aria-controls="deck-album"][aria-expanded="${expanded}"]`;
      if (!expanded) await press("Escape", toggle);
      await evaluate("document.querySelector('[data-cabinet-rack]').focus({ preventScroll: true })");
      await press("Enter", 'dialog[data-collection][data-phase="open"]');
      assert.ok(await evaluate(`!!document.querySelector('[data-deck-player] iframe') &&
        !document.querySelector('${toggle}').checkVisibility({ visibilityProperty: true })`), "Browsing hides the player without unloading it");
      await press("Escape", "[data-cabinet-rack]");
      await evaluate(`document.querySelector('${toggle}').focus({ preventScroll: true })`);
      await focus(toggle);
    }
    await press("Escape", "[data-cabinet-platter]");
    await press("Home", summary);
    for (const selector of order.slice(1, 5)) await press("Tab", selector);
    await press("Enter", screen);
    await press("Enter", '[aria-label="Back to desk"]');
    const apps = mobile ? ["clips", "finder", "safari", "vscode", "music", "mail"] : ["finder", "safari", "vscode", "music", "mail"];
    const item = id => `[data-crt-item="${id}"]`;
    const close = app => `[data-crt-window="${app}"] > button:first-child`;
    await wait(`document.querySelector('${item("project-page-0")}')`, "Safari after entering the studio directly");
    if (!mobile) for (const id of apps) await press("Tab", icon(id));
    await press("Tab", close("reader"));
    if (!mobile) await press("Tab", '[data-crt-window="reader"] > button:nth-child(2)');
    await press("Enter", icon("safari"));
    await wait("document.querySelector('[data-desktop-game]')", "desktop after minimizing Safari");
    if (mobile) {
      await press("Home", icon("clips"));
      await press("Tab", '[aria-label="Back to desk"]', true);
      for (const id of apps) await press("Tab", icon(id));
    } else await press("End", icon("mail"));
    for (const id of ["gaming", "skate"]) await press("Tab", '[data-desktop-game="' + id + '"]');
    await press("Tab", '[data-desktop-game="gaming"]', true);
    await press("Tab", icon(apps.at(-1)), true);
    await press("Home", icon(apps[0]));
    if (await evaluate("document.activeElement.ariaDisabled === 'true'")) await press("Enter", icon(apps[0]));
    if (mobile) {
      await press("ArrowRight", icon("finder"));
      await press("Enter", close("finder"));
      await press("Tab", item("file-portfolio-0"));
      await press("Enter", item("file-projects-0"));
      await press("Tab", item("back"), true);
      await press("Enter", item("file-portfolio-0"));
      await press("Tab", close("finder"), true);
      await press("Enter", icon("finder"));
      await press("ArrowRight", icon("safari"));
      await press("Enter", close("reader"));
      await press("Tab", item("index"));
      await press("Tab", close("reader"), true);
      await press("Enter", icon("safari"));
      await press("End", icon("mail"));
      await press("Enter", close("mail"));
      await press("Tab", item("subject"));
      await press("Enter", item("body"));
      await press("Tab", item("subject"), true);
      await press("Tab", close("mail"), true);
      await press("Enter", icon("mail"));
      await press("ArrowLeft", icon("music"));
      await press("Enter", close("music"));
      await press("Tab", item("songs"));
      await press("Tab", item("artists"));
      await press("Enter", item("artists") + '[aria-pressed="true"]');
      await press("Tab", item("songs"), true);
      await press("Enter", item("songs") + '[aria-pressed="true"]');
      await press("Tab", item("artists"));
      await press("Tab", item("song-0-youtube"));
      await evaluate(`document.querySelector('${close("music")}').focus()`);
      await press("Enter", icon("music"));
      await press("Home", icon("clips"));
      await press("Enter", '[data-part="inputSelect"] button');
      await wait("document.activeElement.textContent.includes('Source · B')", "clip signal on the CRT");
      await press("Escape", icon("clips"));
    } else {
      await press("Enter", close("finder"));
      await press("Tab", '[data-crt-window="finder"] > button:nth-child(2)');
      await press("Tab", item("sidebar-portfolio"));
      await press("Tab", item("sidebar-projects"));
      await press("Enter", item("sidebar-projects") + '[aria-pressed="true"]');
      await wait(`document.querySelector('${item("file-projects-0")}')`, "Finder project folders");
      await evaluate(`document.querySelector('${item("file-projects-2")}').focus({ preventScroll: true })`);
      await press("Enter", item("file-folio-2026-0"));
      await press("Enter", item("back"));
      assert.equal(await evaluate(`document.querySelector('${item("external")}').getAttribute("href")`), "/projects/folio-2026");
      await press("Enter", item("file-folio-2026-0"));
      await press("Tab", item("file-folio-2026-1"));
      await press("Enter", item("back"));
      await press("Enter", item("file-folio-2026-1"));
      await evaluate(`document.querySelector('${item("sidebar-documents")}').focus({ preventScroll: true })`);
      await press("Enter", item("sidebar-documents") + '[aria-pressed="true"]');
      await evaluate(`document.querySelector('${item("file-documents-0")}').focus({ preventScroll: true })`);
      await press("Enter", item("back"));
      await wait(`document.querySelector('[data-crt-window=finder]').textContent.includes("Page 1 of 3")`, "CV in Preview", 45000);
      await press("ArrowRight", item("back"));
      await wait(`document.querySelector('[data-crt-window=finder]').textContent.includes("Page 2 of 3")`, "second CV page", 20000);
      assert.ok(await evaluate(`document.querySelector('${item("external")}').href.endsWith("#page=2")`));
      await press("Enter", item("file-documents-0"));
      await evaluate(`document.querySelector('${close("finder")}').focus()`);
      await press("Enter", icon("finder"));
      await press("ArrowRight", icon("safari"));
      await press("Enter", close("reader"));
      await press("Tab", '[data-crt-window="reader"] > button:nth-child(2)');
      await press("Tab", item("previous"));
      await press("ArrowDown", item("section-achievements"));
      await press("ArrowUp", item("section-projects"));
      await evaluate(`document.querySelector('${close("reader")}').focus()`);
      await press("Enter", icon("safari"));
      await press("End", icon("mail"));
      await press("ArrowLeft", icon("music"));
      await press("Enter", close("music"));
      assert.equal(await evaluate("document.querySelectorAll('[data-crt-window=music] li').length"), 10);
      await press("Tab", '[data-crt-window="music"] > button:nth-child(2)');
      for (let song = 0; song < 5; song++) {
        for (const service of ["youtube", "spotify", "apple"]) await press("Tab", item("song-" + song + "-" + service));
      }
      await evaluate(`document.querySelector('${close("music")}').focus({ preventScroll: true })`);
      await press("Enter", icon("music"));
      await press("ArrowRight", icon("mail"));
      await press("Enter", close("mail"));
      await press("Tab", '[data-crt-window="mail"] > button:nth-child(2)');
      await press("Tab", item("subject"));
      await press("Enter", item("body"));
      await press("Tab", item("send"));
      await press("Enter", item("subject") + '[aria-invalid="true"]');
      await send("Input.insertText", { text: "Hello" });
      await press("Enter", item("body"));
      await send("Input.insertText", { text: "My draft" });
      await press("Tab", item("subject"), true);
      await press("Tab", '[data-crt-window="mail"] > button:nth-child(2)', true);
      await press("Enter", icon("mail"));
      await press("Enter", close("mail"));
      await evaluate(`new Promise(resolve => {
        const minimize = document.querySelector('[data-crt-window=mail] > button:nth-child(2)');
        minimize.focus({ preventScroll: true });
        minimize.click();
        document.activeElement.click();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)));
      })`);
      await focus(close("mail"));
      assert.equal(await evaluate("document.querySelector('[data-crt-item=body]').value"), "My draft");
      await press("Enter", icon("mail"));
    }
    await press("End", icon(apps.at(-1)));
    await press("ArrowLeft", icon(apps.at(-2)));
    await press("ArrowRight", icon(apps.at(-1)));
    for (const id of apps.slice(0, -1).reverse()) await press("Tab", icon(id), true);
    await press("Tab", '[aria-label="Back to desk"]', true);
    for (const id of apps.slice(0, apps.indexOf("vscode") + 1)) await press("Tab", icon(id));
    await press("Enter", '[aria-label="Visual Studio Code window"] button:first-child');
    await press("Enter", icon("vscode"));
    await press("Escape", screen);
    if (!mobile) {
      const panel = '[data-scene-item="panel"]';
      await press("Tab", panel);
      await press("Enter", '[aria-label="Back to desk"]');
      await press("Tab", 'button[aria-pressed="true"]');
      for (const id of ["inputSelect", "inputMode", "syncExternal", "blueOnly", "underScan", "hvDelay",
        "biasR", "biasG", "biasB", "gainR", "gainG", "gainB", "aperture", "brightness", "chroma", "phase", "contrast", "power"]) {
        await press("Tab", `[data-part="${id}"] > :is(button,input)`);
        if (id === "brightness") {
          await key("ArrowRight");
          await wait("document.activeElement.value === '1'", "brightness adjustment");
          await key("Enter");
          await wait("document.activeElement.value === '0'", "brightness reset");
        }
      }
      await press("Escape", panel);
    }
    await press("Escape", summary);
    for (const [slug, destination] of [
      ["galactic-reborn", project(1)],
      ["controller-configurator", '[data-project-appendix="controller-configurator"]'],
    ]) {
      await send("Page.navigate", { url: new URL("/projects/" + slug, base).href });
      await wait(`document.querySelector('.js-only-app[data-renderer-status="ready"]') &&
        !document.querySelector('[data-loader-count]') &&
        document.querySelector('.case-study-overlay button')?.checkVisibility({ visibilityProperty: true })`,
        "the project return control", 90000);
      await press("Tab", ".case-study-overlay button");
      if (mobile) await press("Tab", ".case-study-overlay a");
      await press("Escape", destination);
    }
    console.log(`PASS: ${size.width} × ${size.height}, sections, bidirectional Tab, gallery, CV, vinyl, studio, ${apps.length} Dock icons, CRT controls and direct project URL.`);
  }
  return "PASS: keyboard focus stays in the viewport without displacing WebGL.";
}
