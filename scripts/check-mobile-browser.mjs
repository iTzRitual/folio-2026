import assert from "node:assert/strict";

export async function checkMobileBrowser(devtools, sessionId, base) {
  const send = (method, params) => devtools.send(method, params, sessionId);
  const evaluate = expression => devtools.evaluate(expression, sessionId);
  const wait = async expression => {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    throw new Error(`Mobile check timed out: ${expression}`);
  };
  const frames = () => evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))");
  const press = async key => {
    const codes = { Tab: 9, Enter: 13, Escape: 27, End: 35, Home: 36 };
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", {
        type, key, code: key, windowsVirtualKeyCode: codes[key],
        text: type === "keyDown" && key === "Enter" ? "\r" : "",
      });
    }
  };
  const resize = async (width, height) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
    await wait(`innerWidth === ${width} && innerHeight === ${height} && document.querySelector("canvas")?.clientWidth === ${width}`);
    await evaluate("new Promise(resolve => setTimeout(() => resolve(true), 390))");
    await frames();
  };
  const touch = async point => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const tap = async expression => {
    const point = await evaluate(`(() => {
      const r = (${expression}).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    assert.ok(point.y > 0 && point.y < 844, `Touch outside viewport at ${point.y}`);
    await touch(point);
  };
  const status = "document.querySelector('.js-only-app')?.dataset.rendererStatus === 'ready'";
  await send("Page.enable");
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url: base });
  await wait(`${status} && document.body.style.overflow !== "hidden" && !!document.querySelector(".js-only-app h1")`);
  await evaluate("document.fonts.ready.then(() => true)");
  assert.ok(await evaluate("document.querySelector('canvas').getContext('webgl2') !== null"));
  for (const [width, height] of [[320,568],[568,320],[430,932],[600,900],[768,1024],[844,390],[820,1180],[390,844]]) {
    await resize(width, height);
    console.log(`Checking ${width} × ${height}`);
    await wait("!!document.querySelector('.js-only-app h1')");
    const error = await evaluate(`[...document.querySelectorAll('.js-only-app h1, .js-only-app button')].filter(el => {
      if (el.tagName !== 'H1' && !['Light', 'Dark'].includes(el.textContent.trim())) return false;
      const r = el.getBoundingClientRect();
      return r.left < -2 || r.right > innerWidth + 2 || r.top < -1 || r.bottom > innerHeight + 1;
    }).map(el => [el.textContent,el.getBoundingClientRect().toJSON()])`);
    assert.deepEqual(error, [], `layout at ${width}x${height}`);
  }
  const theme = await evaluate("document.documentElement.dataset.theme");
  await tap(`[...document.querySelectorAll('.js-only-app button')].find(el => el.textContent.trim() === '${theme === "light" ? "Dark" : "Light"}')`);
  await wait(`document.documentElement.dataset.theme !== "${theme}"`);
  await press("Home");
  await wait("document.activeElement?.matches('.section-navigation summary')");
  await press("Enter");
  await press("Tab");
  await press("Tab");
  await press("Enter");
  await wait(`document.activeElement?.matches('h2[data-reading-section="projects"]')`);
  const links = `[...document.querySelectorAll('[data-vertical-rail] [data-featured-project]')]`;
  const projects = await evaluate(`${links}.map(link => ({
    slug: link.dataset.featuredProject, title: link.textContent.trim(), href: link.getAttribute('href'),
  }))`);
  const fallbackProjects = await evaluate(`(() => {
    const heading = [...document.querySelectorAll('.no-js-fallback h3')].find(el => el.textContent === "Featured Projects");
    return [...heading.nextElementSibling.querySelectorAll('li > a:first-of-type')].map(link => ({
      title: link.textContent.trim(), href: link.getAttribute('href')
    }));
  })()`);
  assert.deepEqual(projects.map(p => p.slug), ["magscan", "galactic-reborn", "folio-2026", "sparkball", "gears-of-war-edits"]);
  const path = "/projects/folio-2026";
  assert.deepEqual(projects.map(p => p.href), fallbackProjects.map((p, i) => projects[i].slug === "folio-2026" ? path : p.href));
  const checkLink = async (expression, point = expression) => {
    const href = await evaluate(`(${expression}).getAttribute("href")`);
    await evaluate(`window.checkedProject = null;
      document.addEventListener("click", event => {
        event.preventDefault();
        const link = event.target.closest("a");
        window.checkedProject = [link?.getAttribute("href"), link?.target];
      }, {capture: true, once: true})`);
    const y = await evaluate("scrollY");
    await tap(point);
    await wait("!!window.checkedProject");
    assert.deepEqual(await evaluate("window.checkedProject"), [href, href === path ? "" : "_blank"]);
    assert.equal(await evaluate("location.pathname"), "/");
    assert.ok(Math.abs((await evaluate("scrollY")) - y) < 2);
  };
  for (const [i, project] of projects.entries()) {
    console.log(`Checking ${project.title}`);
    assert.ok(project.title && fallbackProjects[i].title.split(" - ")[0] === project.title);
    const link = `${links}[${i}]`;
    await press("Tab");
    await wait(`document.activeElement === ${link} && ${link}.dataset.active === 'true'
      && !${link}.closest('[inert], [data-folded]') && !document.documentElement.classList.contains('lenis-scrolling')`);
    await frames();
    await checkLink(link);
    await checkLink(link, `${link}.querySelector('[data-project-strip]:not([hidden])')`);
  }
  const repository = "https://github.com/iTzRitual/folio-2026";
  const study = `document.querySelector('dialog[data-post][open][data-state="reading"]')`;
  const studyLink = `${study}.querySelector('a[href^="https://github.com/"]').getAttribute('href')`;
  const closed = "!document.querySelector('dialog[data-post][open]') && document.body.style.overflow !== 'hidden'";
  await evaluate(`history.pushState(null, "", "${path}");
    dispatchEvent(new PopStateEvent("popstate"))`);
  await wait(`!!${study}`);
  assert.equal(await evaluate(studyLink), repository);
  await evaluate("history.back()");
  await wait(closed);
  await evaluate("history.forward()");
  await wait(`!!${study}`);
  assert.equal(await evaluate(studyLink), repository);
  await tap(`${study}.querySelector('[data-post-signature]')`);
  await wait(closed);
  const paper = `document.querySelector('main[aria-label="CV and contact"]').parentElement`;
  const toolbar = `document.querySelector('[aria-controls="contact-messages"]').parentElement`;
  const toolbarOpacity = () => evaluate(`getComputedStyle(${toolbar}).opacity`);
  await press("Home");
  await wait("document.activeElement?.matches('.section-navigation summary') && !scrollY");
  await frames();
  await evaluate("scrollTo(0, document.querySelector('[data-record-distance]').offsetTop - innerHeight)");
  const cabinet = `document.querySelector('[data-cv-cue]:not([hidden])')`;
  const sheet = `document.querySelector('[data-cabinet-paper]:not([hidden])')`;
  await wait(`!!${cabinet}`);
  await tap(cabinet);
  await wait(`!!${sheet} && !!document.querySelector('[aria-controls="contact-messages"]')`);
  assert.ok(await evaluate(`${paper}.hidden && !${toolbar}.getClientRects().length`), "The controls stay hidden while the CV rests on the cabinet");
  await tap(sheet);
  await wait(`!${paper}.hidden && !${paper}.inert && !!${paper}.querySelector('a[download]')`);
  assert.equal(await toolbarOpacity(), "1", "The controls appear when the CV is raised");
  const copy = `${toolbar}.querySelector('button[data-copied]')`;
  const record = `document.querySelector('[data-scene-item="record"]:not([hidden])')`;
  await wait(`${paper}.style.getPropertyValue('--projection').startsWith('matrix(') && ${paper}.querySelector('img')?.naturalWidth > 0`);
  await wait(`!!${record}`);
  assert.ok(await evaluate(`(() => {
    const paper = ${paper};
    const download = paper.querySelector('a[download]');
    const page = paper.querySelector('img');
    const actions = [download, ${copy}];
    const record = ${record};
    const profiles = [...${toolbar}.querySelectorAll('a[target="_blank"]')];
    const controls = [...paper.querySelectorAll('a, button'), record]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    return !paper.querySelector('form') && page.naturalWidth / page.naturalHeight === 595 / 842
      && profiles.length === 3 && profiles.every(el => el.getBoundingClientRect().height >= 44)
      && page.closest('a').href === download.href && download.pathname === '/cv/natan-mokrzycki.pdf'
      && actions.every(el => {
        const r = el.getBoundingClientRect();
        return r.height >= 44 && r.bottom < record.getBoundingClientRect().top;
      })
      && controls.every(el => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
          && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
  })()`), "The full page, profile links, record and floating actions are reachable on mobile");
  assert.equal(await evaluate(`${record}.getAttribute('aria-label')`), "Select vinyl to play");
  await tap(record);
  await wait(`!!document.querySelector('dialog[data-collection][data-phase="open"]')`);
  await press("Escape");
  await wait(`!document.querySelector('dialog[data-collection]') && !!document.querySelector('[data-shelf-link]:not([hidden])')`);
  await press("End");
  await wait(`!!${record} && !${paper}.inert && !${paper}.hidden`);
  await evaluate(`Object.defineProperty(navigator, "clipboard", {
    configurable: true, value: { writeText: async value => { window.copiedEmail = value; } }
  }); true`);
  await tap(copy);
  await wait(`${copy}.querySelector('[role=status]').textContent === 'Email copied'`);
  assert.equal(await evaluate("window.copiedEmail"), "n.mokrzycki@icloud.com");
  await evaluate("delete window.copiedEmail");
  await wait(`${copy}.dataset.copied === 'false'`);
  const pageLink = `${paper}.querySelector('a[aria-label^="Open full CV"]')`;
  for (const [action, number] of [["CV page 3", 3], ["CV page 1", 1], ["Next CV page", 2],
    ["Next CV page", 3], ["Previous CV page", 2], ["Previous CV page", 1], ["CV page 2", 2]]) {
    await tap(`${paper}.querySelector('[aria-label="${action}"]')`);
    await wait(`${pageLink}.querySelector('img:not([hidden])')?.alt.endsWith("page ${number}")`);
    assert.equal(await evaluate(`${pageLink}.hash`), number > 1 ? `#page=${number}` : "");
    assert.equal(await evaluate(`${paper}.querySelector('[data-cv-pages] [aria-current=page]').textContent`), String(number));
    assert.equal(await evaluate(`!!${paper}.querySelector('[aria-label="Copy printed email"]')`), number === 1);
    assert.deepEqual(await evaluate(`Array.from(${paper}.querySelectorAll('[data-cv-pages] [aria-keyshortcuts]'),
      el => !el.disabled && getComputedStyle(el).visibility === 'visible')`), [number > 1, number < 3]);
  }
  const bubble = `${paper}.querySelector('button[aria-controls="contact-messages"]')`;
  const phone = "document.getElementById('contact-messages')";
  const raised = `!${phone}.hidden && !${phone}.inert && document.body.style.overflow === 'hidden'`;
  const lowered = `${phone}.hidden && !${paper}.hidden && !${paper}.inert && document.body.style.overflow !== 'hidden'`;
  const draft = `${phone}.querySelector('textarea')`;
  const suggestion = `[...${phone}.querySelectorAll('button')].find(el => el.textContent === 'A project')`;
  const contactY = await evaluate("scrollY");
  await wait(`!!${bubble} && ${lowered}`);
  const buttons = `[...${toolbar}.querySelectorAll(':scope > :is(a, button)')]`;
  const controlRects = () => evaluate(`${buttons}.map(el => {
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map(Math.round);
  })`);
  const restingControls = await controlRects();
  const [downloadBox, messageBox, emailBox] = restingControls;
  assert.ok(
    Math.abs(downloadBox[0] - emailBox[0]) < 6 &&
    Math.abs(messageBox[0] + messageBox[2] - emailBox[0] - emailBox[2]) < 6,
    "The download and message buttons must align with the edges of the email row",
  );
  await evaluate(`(() => {
    const phone = ${phone};
    window.chatArrival = [];
    const observer = new MutationObserver(() => {
      const count = phone.querySelectorAll('[role=log] p').length;
      const replies = !!${suggestion};
      if (count === window.chatArrival.at(-1)?.count && !replies) return;
      window.chatArrival.push({ count, replies, raised: !phone.inert && !phone.hidden });
      if (replies) observer.disconnect();
    });
    observer.observe(phone, { subtree: true, childList: true, attributeFilter: ['hidden', 'inert'] });
    return true;
  })()`);
  await tap(bubble);
  await wait(`${raised} && !!${suggestion}`);
  assert.deepEqual(await evaluate("window.chatArrival.filter(event => event.count || event.replies)"), [
    { count: 1, replies: false, raised: true },
    { count: 2, replies: true, raised: true },
  ], "The phone rises before the greeting, prompt and quick replies");
  await evaluate("delete window.chatArrival");
  assert.ok(await evaluate(`(() => {
    const phone = ${phone};
    const r = phone.getBoundingClientRect();
    return (${paper}.inert || ${paper}.hidden) && phone.style.transform.startsWith('matrix3d(')
      && r.width > innerWidth * .7 && r.left > 0 && r.right < innerWidth && r.top > 0 && r.bottom < innerHeight
      && parseFloat(getComputedStyle(${draft}).fontSize) >= 16
      && !phone.querySelector('button[aria-pressed]') && !phone.textContent.includes('Afterglow');
  })()`), "The raised phone has a readable projected screen and the CV is put away");
  assert.deepEqual(await controlRects(), restingControls, "The toolbar stays in place above both hands");
  assert.equal(await toolbarOpacity(), "1", "The controls remain visible above the phone");
  assert.ok(await evaluate(`${buttons}.every(el => {
    const r = el.getBoundingClientRect();
    return r.bottom + 10 < ${phone}.getBoundingClientRect().top &&
      el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  })`), "Download, return to CV and copy email remain accessible in the chat");
  await tap(`${toolbar}.querySelector('[data-copied]')`);
  await wait(`${toolbar}.querySelector('[data-copied]').dataset.copied === 'true'`);
  assert.equal(await evaluate("window.copiedEmail"), "n.mokrzycki@icloud.com");
  await evaluate("delete window.copiedEmail; delete navigator.clipboard");
  await tap(suggestion);
  await wait(`document.activeElement === ${draft} && ${draft}.value.length > 0`);
  await send("Input.insertText", { text: "an installation." });
  const message = await evaluate(`${draft}.value`);
  await tap(`${toolbar}.querySelector('[aria-label="Back to CV"]')`);
  await wait(lowered);
  assert.equal(await evaluate(`${pageLink}.hash`), "#page=2");
  assert.deepEqual(await controlRects(), restingControls);
  assert.equal(await evaluate("scrollY"), contactY);
  await tap(bubble);
  await wait(raised);
  assert.equal(await evaluate(`${draft}.value`), message);
  assert.equal(await evaluate(`${phone}.querySelectorAll('[role=log] p').length`), 2);
  await tap(`${phone}.querySelector('[aria-label="Continue"]')`);
  await wait(`!!${phone}.querySelector('input[type=email]')`);
  await tap(`${phone}.querySelector('input[type=email]')`);
  await send("Input.insertText", { text: "visitor@example.com" });
  await tap(`${phone}.querySelector('[aria-label="Review draft"]')`);
  const mail = `${phone}.querySelector('a[href^="mailto:"]')`;
  await wait(`!!${mail}`);
  const url = new URL(await evaluate(`${mail}.href`));
  assert.equal(url.pathname, "n.mokrzycki@icloud.com");
  assert.equal(url.searchParams.get("body"), `${message.trim()}\r\n\r\nReply to visitor@example.com`);
  await press("Escape");
  await wait(lowered);
  assert.equal(await evaluate(`${pageLink}.hash`), "#page=2");
  assert.deepEqual(await controlRects(), restingControls);
  assert.equal(await evaluate("scrollY"), contactY);
  await evaluate("document.activeElement?.blur()");
  await press("Home");
  await wait(`scrollY === 0 && ${paper}.hidden`);
  await frames();
  assert.ok(await evaluate(`scrollY === 0 && ${paper}.hidden`), "Home must release the CV camera before the hero returns");
  await evaluate("scrollTo(0, document.querySelector('[data-record-distance]').offsetTop - innerHeight)");
  await wait("Math.abs(scrollY + innerHeight - document.querySelector('[data-record-distance]').offsetTop) < 2 && !!document.querySelector('.workstation-html-overlay-hidden')");
  await frames();
  assert.ok(await evaluate(`!document.querySelector('button[aria-label="Desk lamp"]:not([hidden]), [data-desk-guide]')`));
  const login = `document.querySelector('button[aria-label="Log in to CRT"]:not([hidden])')`;
  const leave = `document.querySelector('button[aria-label="Back to desk"]:not([hidden])')`;
  await wait(`!!${login}`);
  await evaluate("performance.clearResourceTimings()");
  await tap(login);
  await wait(`!!${leave} && !${login}`);
  await new Promise(resolve => setTimeout(resolve, 1350));
  const source = "performance.getEntriesByName(location.origin + '/source-manifest.json').some(entry => entry.responseStatus === 200)";
  assert.equal(await evaluate(source), false, "Signing in shows the desktop without opening an app");
  await touch({ x: 195, y: 490 });
  await wait(source);
  await wait('!!document.querySelector("[data-crt-window=vscode]")');
  const deskScroll = await evaluate("scrollY");
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{x: 196, y: 460}] });
  for (const y of [439, 414, 384, 350]) {
    await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{x: 196, y}] });
    await frames();
  }
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert.equal(await evaluate("scrollY"), deskScroll, "Dragging the code keeps the page still");
  await tap(leave);
  await wait(`!!${login} && !${leave}`);
  const swipeDown = async () => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 28, y: 138 }] });
    for (const y of [216, 328, 438, 558, 698, 793]) {
      await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 28, y }] });
      await frames();
    }
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await tap(login);
  await wait(`!!${leave} && !${login}`);
  await swipeDown();
  await wait(`!!${login} && !${leave}`);
  assert.equal(await evaluate("scrollY"), deskScroll, "One swipe exits the CRT without leaving the desk");
  const flick = async direction => {
    const height = await evaluate("innerHeight");
    for (let i = 0; i <= 6; i++) {
      const y = height * (.5 + direction * (.42 - i * .14));
      await send("Input.dispatchTouchEvent", { type: i ? "touchMove" : "touchStart", touchPoints: [{ x: 28, y }] });
      await new Promise(resolve => setTimeout(resolve, 16));
    }
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await new Promise(resolve => setTimeout(resolve, 1700));
  };
  const desk = "document.querySelector('[data-record-distance]').offsetTop - innerHeight";
  const progress = `(1 + (scrollY - (${desk})) / (1.75 * innerHeight))`;
  for (const [width, height] of [[390, 844], [844, 390]]) {
    await resize(width, height);
    await evaluate(`scrollTo(0, ${desk})`);
    await wait(`!!${login}`);
    await flick(-1);
    assert.ok(await evaluate(`${progress} < .25`), "One downward flick crosses the phone toward Bio");
    await evaluate(`scrollTo(0, ${desk} - 1.75 * innerHeight)`);
    await frames();
    await flick(1);
    assert.ok(await evaluate(`Math.abs(scrollY - (${desk})) < 2`), "One upward flick reaches the desk");
    await evaluate(`scrollTo(0, ${desk} - .62 * 1.75 * innerHeight)`);
    await frames();
    const drag = async (type, fraction) => {
      await send("Input.dispatchTouchEvent", { type, touchPoints: [{ x: 28, y: height * fraction }] });
      await frames();
    };
    await drag("touchStart", .72);
    for (const y of [.64, .56, .48, .4, .32]) await drag("touchMove", y);
    const peak = await evaluate(progress);
    assert.ok(peak > .53 && peak < .8, "A slow drag crosses the middle without a stop");
    for (const y of [.4, .48, .56, .61, .62]) await drag("touchMove", y);
    await new Promise(resolve => setTimeout(resolve, 200));
    const interrupted = await evaluate(progress);
    assert.ok(interrupted < .49 && interrupted > .3, "The same gesture can reverse mid-reveal");
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await new Promise(resolve => setTimeout(resolve, 950));
    assert.ok(Math.abs((await evaluate(progress)) - interrupted) < .035, "A short release stays near the interruption");
    for (const p of [.25, .5, .75]) {
      await evaluate(`scrollTo(0, ${desk} - ${1 - p} * 1.75 * innerHeight)`);
      await frames();
      await resize(height, width);
      assert.ok(Math.abs((await evaluate(progress)) - p) < .005, "Rotation preserves the reveal fraction");
      await resize(width, height);
      assert.ok(Math.abs((await evaluate(progress)) - p) < .005, "The reveal stays where the gesture stopped");
    }
  }
  await resize(390, 844);
  await evaluate(`scrollTo(0, ${desk} - 1.75 * innerHeight)`);
  await wait("!document.querySelector('.workstation-html-overlay-hidden') && document.body.style.overflow !== 'hidden'");
  await send("Page.navigate", { url: base });
  const studio = `document.querySelector('[data-passage="studio"]:not([hidden])')`;
  await wait(`!location.search && ${status} && document.body.style.overflow !== "hidden" && !!${studio}`);
  await evaluate(`${studio}.click()`);
  await wait(`!!${login} && !document.documentElement.classList.contains('lenis-scrolling')`);
  await tap(login);
  await wait(`!!document.querySelector('[data-crt-window="reader"] [data-crt-item="read"]')`);
  await new Promise(resolve => setTimeout(resolve, 1350));
  await touch({ x: 254, y: 301 });
  await wait(`${links}[0]?.dataset.active === 'true' && !document.documentElement.classList.contains('lenis-scrolling')`);
  const project = await evaluate(`${links}[0].getBoundingClientRect().toJSON()`);
  assert.ok(project.top > 0 && project.bottom <= 844 && project.height > 0, "A Safari tap must scroll past the phone to Featured Projects");
  await send("Emulation.setEmulatedMedia", { features: [{name:"prefers-reduced-motion",value:"reduce"}] });
  await send("Page.navigate", { url: new URL(path, base).href });
  await wait(`${status} && !!${study}`);
  assert.equal(await evaluate(studyLink), repository);
  return `PASS: mobile WebGL, eight viewports, theme, vinyl collection, CV download, pagination, email copy, phone handoff, chat draft and mailto review, ${projects.length} vertical project previews, touch entry, history, CRT login, editor launch, touch scroll, logout, reverse scroll, Safari return to Featured Projects and reduced-motion direct entry.`;
}
