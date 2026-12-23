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
  await tap(`document.querySelector('button[aria-label="Scroll to explore CV"]')`);
  await wait("Math.abs(scrollY - innerHeight * .5) < 2");
  await frames();
  const projectY = await evaluate(`(() => {
    const y = text => Array.from(document.querySelectorAll('.js-only-app p')).find(el => el.textContent === text).getBoundingClientRect().top;
    return scrollY + (y("Featured Projects") - y("Experience")) * 1.01;
  })()`);
  const buttons = `[...document.querySelectorAll('button[aria-label^="Open case study:"]')]`;
  const titles = await evaluate(`${buttons}.map(b => b.getAttribute('aria-label').split(': ')[1])`);
  assert.equal(titles.length, 8);
  const preview = "document.querySelector('button[data-project]:not([hidden])')";
  let path;
  for (const [i, title] of titles.entries()) {
    console.log(`Checking ${title}`);
    await evaluate(`window.scrollTo(0, ${Math.round(projectY + i * 219)})`);
    await wait(`${preview}?.dataset.project === ${JSON.stringify(title)}`);
    await wait(`!${buttons}[${i}].closest('[inert]')`);
    await frames();
    const y = await evaluate("scrollY");
    await tap(i % 2 ? preview : `${buttons}[${i}]`);
    await wait("location.pathname.startsWith('/projects/') && !!document.querySelector('[data-study-scroll]') && getComputedStyle(document.querySelector('[data-study-scroll]')).opacity === '1'");
    path = await evaluate("location.pathname");
    await evaluate("document.querySelector('[data-study-scroll]').scrollTo(0, 500)");
    await frames();
    assert.equal(await evaluate("scrollY"), y);
    await tap("document.querySelector('[data-study-scroll] button')");
    await wait("location.pathname === '/' && document.body.style.overflow !== 'hidden'");
    assert.ok(Math.abs((await evaluate("scrollY")) - y) < 2);
  }
  await evaluate("history.forward()");
  await wait("!!document.querySelector('[data-study-scroll]')");
  await evaluate("history.back()");
  await wait("!document.querySelector('[data-study-scroll]') && document.body.style.overflow !== 'hidden'");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "End", code: "End", windowsVirtualKeyCode: 35 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "End", code: "End", windowsVirtualKeyCode: 35 });
  await wait("!!document.querySelector('[aria-label=Contact][role=group]:not([hidden]):not([inert]) a[download]')");
  assert.equal(await evaluate("document.querySelector('[role=group][aria-label=Contact] a').href"), "mailto:hello@natanmokrzycki.com");
  await wait(`document.querySelector('[role=group][aria-label=Contact]').style.transform.startsWith('matrix(')`);
  assert.ok(await evaluate(`(() => {
    const paper = document.querySelector('[role=group][aria-label=Contact]');
    const experience = paper.querySelector('section');
    const form = paper.querySelector('form');
    const controls = [...paper.querySelectorAll('a, input, textarea, button')];
    return paper.scrollWidth <= paper.clientWidth && paper.scrollHeight <= paper.clientHeight
      && experience.scrollHeight <= experience.clientHeight && form.scrollHeight <= form.clientHeight
      && controls.every(el => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
          && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
  })()`), "The experience entry fits and every link and form control is reachable on the held CV");
  assert.ok(await evaluate(`(() => {
    const form = document.querySelector('[aria-label=Contact] form');
    if (!form || form.checkValidity()) return false;
    form.elements.email.value = 'hello@example.com';
    form.elements.message.value = 'Testing a draft';
    if (!form.checkValidity()) return false;
    form.requestSubmit();
    return true;
  })()`), "The letter accepts a reply address and message");
  const action = "document.querySelector('[aria-label=Contact] form button')";
  await wait(`${action}.textContent.includes('Write another')`);
  assert.equal(await evaluate("document.querySelector('[aria-label=Contact] [role=status]').textContent"), "Message sent");
  await tap(action);
  await wait(`${action}.textContent.includes('Send message')`);
  assert.ok(await evaluate("!document.querySelector('[aria-label=Contact] form').checkValidity()"));
  await evaluate("document.activeElement?.blur()");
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
  await touch({ x: 218, y: 490 });
  await wait(source);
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
  await evaluate("scrollBy(0, -innerHeight * 2)");
  await wait("!document.querySelector('.workstation-html-overlay-hidden') && document.body.style.overflow !== 'hidden'");
  await send("Emulation.setEmulatedMedia", { features: [{name:"prefers-reduced-motion",value:"reduce"}] });
  await send("Page.navigate", { url: new URL(path, base).href });
  await wait(`${status} && !!document.querySelector('[data-study-scroll]')`);
  return "PASS: mobile WebGL, eight viewports, theme, contact form, CV, eight scroll previews, touch entry, history, CRT login, editor launch, touch scroll, logout, reverse scroll and reduced-motion direct entry.";
}
