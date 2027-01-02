import assert from "node:assert/strict";

const viewports = [[1024, 420], [901, 780], [960, 720], [1024, 768], [1440, 900], [1920, 1080]];

export async function checkLayoutBrowser(devtools, sessionId, base) {
  const send = (method, params) => devtools.send(method, params, sessionId);
  const evaluate = expression => devtools.evaluate(expression, sessionId);
  const wait = async (expression, label) => {
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline) {
      try { if (await evaluate(expression)) return; }
      catch (error) {
        if (!/Execution context was destroyed|Cannot find context|Inspected target navigated/.test(error.message)) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(`Layout check timed out: ${label}`);
  };
  const contract = () => evaluate("JSON.parse(document.querySelector('[data-layout-contract]').dataset.layoutContract)");
  const findLine = (line, section) => `(() => {
    const line = ${JSON.stringify(line)};
    const element = [...document.querySelectorAll('[data-portfolio-fixture] ${section === "projects" ? "[data-featured-project]" : ":is(p, h3)"}')].find(p => !p.closest('.no-js-fallback') && p.textContent.replaceAll('\\u200b','').trim() === line.trim());
    if (!element) return null;
    const r = element.getBoundingClientRect();
    return {x:r.x,y:r.y + (element.hasAttribute("data-featured-project") ? r.height / 2 : 0),width:r.width,height:r.height,visibility:getComputedStyle(element).visibility};
  })()`;
  const frame = () => send("Page.captureScreenshot", { format: "png" });
  const scroll = async y => {
    await evaluate(`window.scrollTo(0, ${y})`);
    await frame();
    await frame();
  };
  await send("Page.enable");
  let scenarios = 0;
  for (const input of ["fine", "coarse"]) {
    for (const bio of ["narrative", "manifesto", "facts"]) {
      await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await send("Page.navigate", { url: new URL(`/lab/regression?fixture=portfolio&input=${input}&bio=${bio}`, base).href });
      await wait("document.querySelector('[data-portfolio-fixture]')?.dataset.rendererStatus === 'ready' && document.querySelector('[data-portfolio-fixture]')?.dataset.fontsReady === 'true' && document.fonts.status === 'loaded'", `${input}/${bio} ready`);
      for (const [width, height] of viewports) {
        const label = `${width}x${height}/${input}/${bio}`;
        await scroll(0);
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
        await wait(`(() => { const c = JSON.parse(document.querySelector('[data-layout-contract]')?.dataset.layoutContract ?? 'null'); return c?.width === ${width} && c?.height === ${height}; })()`, `${label} viewport`);
        const { layout, restY, transitionDistance, depthScale, scrollHeight } = await contract();
        await wait(`Math.abs(document.querySelector('[data-portfolio-fixture] > main.pointer-events-none').getBoundingClientRect().height - ${scrollHeight}) < 2`, `${label} spacer reflow`);
        for (const [section, lines] of Object.entries(layout.sectionLines)) {
          const parts = section === "experience" ? layout.experience.runs : layout.qualifications[section]?.runs;
          const first = parts ? parts[0].text : lines[0];
          const target = Math.max(transitionDistance, Math.min(transitionDistance + layout.overflow, transitionDistance + layout.sections[section].bodyY + (restY - height * 0.45) / depthScale));
          await scroll(target);
          await wait(`${findLine(first, section)} !== null`, `${label}/${section} line mount`);
          if (section === "skills") {
            const pad = "[data-portfolio-fixture] [data-pad]";
            await wait(`document.querySelectorAll('${pad} button').length === ${lines.length}`, `${label}: all seven keys`);
            const rect = await evaluate(`document.querySelector('${pad}').getBoundingClientRect().toJSON()`);
            const distance = await evaluate("scrollY") - transitionDistance;
            const y = restY + (layout.sections.skills.bodyY - distance) * depthScale;
            assert.ok(Math.abs(rect.y - y) < 3 && rect.x > 0 && rect.right < width, `${label}: keyboard aligns with its section`);
            assert.equal(await evaluate(`document.querySelector('${pad} button').ariaPressed`), "true", `${label}: Web starts active`);
            continue;
          }
          if (parts) {
            const rows = await evaluate(`[...document.querySelectorAll('[data-portfolio-fixture] :is(p, h3)')].filter(p => !p.closest('.no-js-fallback')).map(p => {
              const {x,y,width} = p.getBoundingClientRect();
              return {x,y,width,text:p.textContent.trim()};
            })`);
            const distance = await evaluate("scrollY") - transitionDistance;
            for (const part of parts) {
              const expected = restY + (layout.sections[section].bodyY + part.y - distance) * depthScale;
              const row = rows.find(r => r.text === part.text && Math.abs(r.y - expected) < 3);
              assert.ok(row, `${label}/${section}: missing ${part.text}`);
              assert.ok(Math.abs(row.y - expected) < 3, `${label}/${section}: ${part.text} at ${row.y}, expected ${expected}`);
              assert.ok(row.x >= -2 && row.x + row.width <= width + 2, `${label}/${section}: clipped ${part.text}`);
            }
            continue;
          }
          for (const line of lines) {
            const row = await evaluate(findLine(line, section));
            assert.ok(row, `${label}/${section}: every measured line is rendered (${line})`);
            assert.ok(row.x >= -2 && row.x + row.width <= width + 2, `${label}/${section}: row leaves the viewport (${row.x}, ${row.width})`);
          }
          const rect = await evaluate(findLine(first, section));
          assert.ok(Object.values(rect).slice(0, 4).every(Number.isFinite), `${label}/${section}: finite DOM geometry`);
          const actualScroll = await evaluate("scrollY");
          const distance = actualScroll - transitionDistance;
          const pinned = section === "projects"
            ? Math.min(layout.projectStage.travel, Math.max(0, distance - layout.sections.projects.headingY)) : 0;
          const expectedY = restY + (layout.sections[section].bodyY + pinned - distance) * depthScale;
          assert.ok(Math.abs(rect.y - expectedY) < 3, `${label}/${section}: body projection ${rect.y} differs from ${expectedY}`);
          assert.ok(rect.x >= -2 && rect.x + rect.width <= width + 2, `${label}/${section}: text leaves the viewport (${rect.x}, ${rect.width})`);
          if (lines.length > 1) {
            const next = await evaluate(findLine(lines[1], section));
            assert.ok(next, `${label}/${section}: second line exists`);
            const pitch = section === "projects" ? layout.projectLineHeight : layout.bodyLineHeight;
            assert.ok(Math.abs(next.y - rect.y - pitch * depthScale) < 2, `${label}/${section}: DOM row pitch differs from layout`);
          }
        }
        await scroll(transitionDistance + layout.overflow);
        const lastBio = layout.bio.lines.at(-1).text;
        await wait(`${findLine(lastBio)} !== null`, `${label} Bio mount`);
        const lastRect = await evaluate(findLine(lastBio));
        assert.ok(lastRect.y >= 0 && lastRect.y + lastRect.height <= height + 2, `${label}: final Bio line must be reachable before workstation reveal`);
        scenarios++;
        console.log(`PASS: layout ${label}`);
      }
    }
  }
  await checkProjectCaptions({ send, evaluate, wait }, base);
  await checkCenteredStory({ send, evaluate, wait }, base);
  await send("Emulation.clearDeviceMetricsOverride");
  return `PASS: ${scenarios} mounted production-scene viewport/Bio/input scenarios retain font-ready DOM projections, row pitches, horizontal clearance, scroll extents and a reachable final Bio line.`;
}

async function checkProjectCaptions({ send, evaluate, wait }, base) {
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: new URL("/#projects", base).href });
  const rail = "[data-project-controls]:not([data-folded])";
  const link = rail + " a[data-featured-project]:not([data-folded])";
  const ready = `document.fonts.status === "loaded" && !document.querySelector('[data-loader-count]') &&
    document.querySelectorAll('${link}').length >= 3 && scrollY > 0`;
  await wait(ready, "project preview");
  const start = await evaluate("scrollY");
  const check = async () => {
    const rows = await evaluate(`[...document.querySelectorAll('${link}')].map(title => {
      const caption = document.getElementById(title.getAttribute("aria-describedby"));
      const measure = el => {
        const { left, right, height } = el.getBoundingClientRect();
        return { left, right, height, scale: new DOMMatrixReadOnly(getComputedStyle(el).transform).d };
      };
      return {
        slug: title.dataset.featuredProject, active: title.ariaCurrent === "true", title: measure(title),
        caption: caption?.dataset.projectCaption === title.dataset.featuredProject && caption.children.length === 1 && caption.textContent.trim() && measure(caption),
      };
    })`);
    assert.equal(rows.filter(row => row.active).length, 1);
    assert.ok(rows.length >= 3, "visible neighboring slides");
    for (const [i, { title, caption, slug }] of rows.entries()) {
      assert.ok(caption?.height > 0, `${slug}: visible project description`);
      assert.ok(Math.abs(title.left - caption.left) < 1, `${slug}: aligned title and description`);
      assert.ok(Math.abs(title.scale - caption.scale) < .001, `${slug}: shared projection scale`);
      const next = rows[i + 1]?.title;
      if (next) {
        const gap = next.left - Math.max(caption.right, title.right);
        assert.ok(gap >= (next.left - title.left) * .15, `${slug}: text clears the next slide`);
      }
    }
    return rows;
  };
  assert.equal(await evaluate("document.querySelector('[data-work-variants]') === null"), true);
  assert.equal(await evaluate(`document.querySelector('[data-featured-project="folio-2026"]').getAttribute("href")`), "/projects/folio-2026");
  const [first, second] = await check();
  await evaluate(`document.querySelector('${link}').focus({ preventScroll: true })`);
  for (const type of ["keyDown", "keyUp"]) {
    await send("Input.dispatchKeyEvent", { type, key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  }
  await wait(`document.activeElement?.matches('${link}[data-project-index="1"][aria-current="true"]')`, "second project focused");
  const moved = (await check()).find(row => row.active);
  assert.equal(first.active, true);
  assert.equal(moved.slug, second.slug);
  assert.ok(moved.title.left < second.title.left, "the second title moves with the slide");
  const y = await evaluate(`new Promise(resolve => {
    let last = scrollY, stable = 0;
    function tick() {
      stable = last === scrollY ? stable + 1 : 0;
      last = scrollY;
      if (stable >= 4) resolve(last);
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })`);
  assert.ok(y > start, "the gallery advanced beyond the linked section");
  const origin = await evaluate("performance.timeOrigin");
  await send("Page.reload");
  await wait(`performance.timeOrigin !== ${origin} && ${ready}`, "restored gallery");
  assert.ok(Math.abs((await evaluate("scrollY")) - y) < 1, "reload preserves the reading position over the original hash");
  assert.equal((await check()).find(row => row.active).slug, second.slug);
  console.log("PASS: Active and neighboring descriptions follow their titles with clear space between projects.");
}

async function checkCenteredStory({ send, evaluate, wait }, base) {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const mobile = width === 390;
    await send("Page.navigate", { url: "about:blank" });
    await send("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
    await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await send("Page.navigate", { url: new URL("/projects/folio-2026", base).href });
    await wait(`document.querySelector('dialog[data-post][open][data-variant="D"][data-state="reading"]') &&
      document.querySelector('.js-only-app h2[data-reading-section="experience"]') &&
      document.querySelector('.js-only-app h2[data-reading-section="projects"]') &&
      document.querySelector('.js-only-app h3 a[data-reading-section="experience"]') &&
      document.fonts.status === 'loaded'`, "centered Folio article");
    assert.equal(await evaluate(`!!document.querySelector('.js-only-app[data-renderer-status="ready"]') &&
      !document.querySelector('[aria-label="Loading portfolio"]') &&
      !!document.querySelector('dialog[data-post][open][data-live]')`), true, "direct article entry waits for WebGL and the loader");
    const page = await evaluate(`(() => {
      const dialog = document.querySelector('dialog[data-post]');
      const type = selector => {
        const { fontSize, fontFamily, fontWeight, letterSpacing } = getComputedStyle(document.querySelector(selector));
        return { size: parseFloat(fontSize), fontFamily, fontWeight, letterSpacing };
      };
      const screen = dialog.querySelector('[data-post-screen]').getBoundingClientRect();
      return {
        title: type('article h1 [data-post-title]'),
        experience: type('.js-only-app h2[data-reading-section="experience"]'),
        projects: type('.js-only-app h2[data-reading-section="projects"]'),
        chapter: type('[data-post] article section h2'),
        employer: type('.js-only-app h3 a[data-reading-section="experience"]'),
        body: type('[data-post] article section p'),
        caption: type('[data-post] article figcaption'),
        overflow: dialog.scrollWidth - dialog.clientWidth,
        center: screen.left + screen.width / 2, width: screen.width
      };
    })()`);
    assert.deepEqual(page.title, page.experience);
    assert.deepEqual(page.title, page.projects);
    assert.deepEqual(page.chapter, page.employer);
    assert.ok(page.title.size > page.chapter.size && page.chapter.size > page.body.size && page.body.size > page.caption.size);
    assert.equal(page.overflow, 0);
    assert.ok(Math.abs(page.center - width / 2) <= 1);
    assert.ok(page.width > 0 && (mobile || page.width < width * .7));
    console.log(`PASS: Folio title matches Experience and Featured Projects at ${width} × ${height}.`);
    const active = slug => `!!document.querySelector('[data-featured-project="${slug}"][data-active="true"]')`;
    await wait(`document.querySelector('dialog[data-live] [data-post-title][data-printed]') && ${active("folio-2026")}`, "live Folio cover");
    const slug = mobile ? "magscan" : "galactic-reborn";
    const frames = await evaluate(`new Promise(resolve => {
      const dialog = document.querySelector("dialog[data-post]");
      const article = dialog.querySelector("article");
      const deadline = performance.now() + 3000;
      let turning = 0;
      let masked = false;
      function frame() {
        if (dialog.hasAttribute("data-turning")) masked = true;
        if (getComputedStyle(article).pointerEvents === "none") turning++;
        else if (dialog.dataset.project === "${slug}") return resolve(masked ? turning : 0);
        if (performance.now() > deadline) return resolve(0);
        requestAnimationFrame(frame);
      }
      dialog.querySelector('[data-post-index] button[data-project="${slug}"]').click();
      requestAnimationFrame(frame);
    })`);
    assert.ok(frames >= 2, "the published reader animates the change before unlocking the next article");
    await wait(`document.querySelector('dialog[data-live] [data-post-screen][data-loop]') && ${active(slug)}`, "selected film ready on the rail");
    const target = await evaluate("window.scrollY");
    await evaluate(`document.querySelector('[data-post-signature]').click()`);
    await wait(`!document.querySelector('dialog[data-post][open]') && ${active(slug)}`, "signature returns to the selected project");
    await send("Page.captureScreenshot", { format: "png" });
    assert.equal(await evaluate("window.scrollY"), target);
    assert.ok(await evaluate(active(slug)));
    console.log(`PASS: The reader returns to ${slug} at ${width} × ${height}.`);
  }
  await send("Page.navigate", { url: "about:blank" });
  await wait("location.href === 'about:blank'", "fresh chapter visit");
  await send("Page.navigate", { url: new URL("/projects/folio-2026#glass", base).href });
  const ready = `!!document.querySelector('dialog[data-live][data-state="reading"] #glass[data-printed]')`;
  await wait(ready, "linked chapter in WebGL");
  const { y, origin, offset } = await evaluate(`(() => {
    const heading = document.getElementById("glass");
    const dialog = heading.closest("dialog");
    const offset = heading.getBoundingClientRect().top - parseFloat(getComputedStyle(dialog).scrollPaddingTop);
    dialog.scrollTop += heading.getBoundingClientRect().top;
    return { y: dialog.scrollTop, origin: performance.timeOrigin, offset };
  })()`);
  assert.ok(Math.abs(offset) <= 1, "the heading sits at the start of the reading column");
  await send("Page.reload");
  await wait(`performance.timeOrigin !== ${origin} && ${ready}`, "restored article");
  assert.ok(Math.abs(await evaluate("document.querySelector('dialog[data-post]').scrollTop") - y) <= 1);
  console.log("PASS: Opening a chapter and refreshing the article preserve the reader position.");
  await send("Emulation.setTouchEmulationEnabled", { enabled: false });
}
