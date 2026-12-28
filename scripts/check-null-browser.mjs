import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const sizes = [[1920,1080], [1440,900], [1366,768], [1280,720], [1024,768], [390,844], [375,812], [844,390]];
const keyCodes = { Enter: 13, Escape: 27, " ": 32, Tab: 9, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39 };

export async function checkNullBrowser(devtools, session, base, out) {
  await mkdir(out, { recursive: true });
  const send = (method, params) => devtools.send(method, params, session);
  const read = expression => devtools.evaluate(expression, session);
  const fail = [];
  devtools.socket.addEventListener("message", event => {
    const { method, params, sessionId } = JSON.parse(event.data);
    if (sessionId !== session) return;
    if (method === "Runtime.exceptionThrown") fail.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
    if (method === "Runtime.consoleAPICalled" && params.type === "error") fail.push(params.args.map(arg => arg.value || arg.description).join(" "));
    if (method === "Network.responseReceived" && params.response.status >= 400) fail.push(params.response.status + " " + params.response.url);
  });
  await Promise.all(["Page", "Network", "Runtime"].map(name => send(name + ".enable")));
  const wait = async (probe, label, target = session) => {
    const until = Date.now() + 20000;
    while (Date.now() < until) {
      if (fail.length) throw Error(fail.join("\n"));
      if (await devtools.evaluate("!!(" + probe + ")", target)) return;
      await pause(40);
    }
    throw Error("Timeout waiting for " + label);
  };
  const page = 'document.querySelector("canvas[data-screen]")';
  const screen = () => read(page + '?.dataset.screen');
  const expect = async name => assert.equal(await screen(), name, "Expected " + name);
  const idle = () => wait(page + '?.dataset.busy === "false"', "animation");
  const ready = () => wait(page + '?.dataset.screen === "menu"', "menu");
  const production = process.argv.includes("--production");
  const standalone = async () => {
    const files = await read('performance.getEntriesByType("resource").map(entry => new URL(entry.name).pathname)');
    assert.deepEqual(files.filter(url => /\.(glb|gltf|hdr|exr)$|\/draco\/|source-manifest\.json|\/NULL-Kit\//i.test(url)), []);
    assert.equal(await read('!!document.querySelector("[data-null-lab], .js-only-app canvas[data-engine]")'), false);
    if (!production) return;
    const response = await fetch(new URL("/lab/null", base));
    assert.equal(response.status, 404, "Lab must be unavailable outside development");
    const chunks = new Set(files.filter(url => url.startsWith("/_next/static/chunks/") && url.endsWith(".js")));
    const missingPage = (await response.text()).match(/\/_next\/static\/chunks\/[\w.~%-]+\.js/g) ?? [];
    assert.ok(missingPage.length, "Expected application chunks on the 404 page");
    let active = false;
    for (const url of new Set([...chunks, ...missingPage])) {
      const source = await (await fetch(new URL(url, base))).text();
      active ||= chunks.has(url) && source.includes("folio.null.run.v1");
      assert.equal(/Scenario preset|SCANNER FIXED|Replay seed \+ commands|Load preset|WorkstationScene|DRACOLoader/.test(source), false, "Unexpected lab or room code in " + url);
    }
    assert(active, "Production check visited the NULL_ runtime");
    console.log("PASS lab returns 404 without lab tools, no lab tools, room code, models or editor manifest on /null");
  };
  let location = "run";
  const save = () => read('JSON.parse(localStorage.getItem("folio.null.' + location + '.v1"))');
  const recordRun = async name => {
    const state = await save();
    assert.equal(state.phase, "complete");
    await writeFile(path.join(out, "run-" + name + ".json"), JSON.stringify(state, null, 2) + "\n");
  };
  const status = () => read('document.querySelector("[data-null-controls] p")?.textContent');
  const shot = async (name, delay = 270) => {
    if (delay) await pause(delay);
    const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 94 });
    await writeFile(path.join(out, name + ".jpg"), Buffer.from(data, "base64"));
  };
  const size = async (width, height) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 960 });
    await send("Emulation.setTouchEmulationEnabled", { enabled: width < 960 });
  };
  const press = async (...keys) => {
    for (const key of keys) {
      const code = key === " " ? "Space" : key.length > 1 ? key : (/\d/.test(key) ? "Digit" : "Key") + key.toUpperCase();
      const virtual = keyCodes[key] || key.toUpperCase().charCodeAt(0);
      for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: virtual, nativeVirtualKeyCode: virtual, text: key === "Enter" && type === "keyDown" ? "\r" : "" });
      }
    }
  };
  const selected = () => read('Array.from(document.querySelectorAll(\'[data-null-controls] [aria-pressed="true"]\'), el => el.dataset.action)');
  const click = async (x, y) => {
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
  };
  const tap = async (x, y) => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const skip = async () => {
    await read('if (' + page + '.dataset.busy === "true") document.querySelector(\'[data-action="skip"]\').click()');
    await idle();
  };
  const doKeys = async (...keys) => {
    await press(...keys);
    await skip();
  };
  const resumeDuring = async (command, phase, ...keys) => {
    await press(...keys);
    const snapshot = await save();
    assert.equal(snapshot.history.at(-1).type, command);
    assert.equal(await read(page + ".dataset.busy"), "true");
    await send("Page.reload");
    await ready();
    await doKeys("Enter");
    await expect(phase);
    assert.deepEqual(await save(), snapshot);
    console.log("PASS reloaded during " + command + " with consistent " + phase + " state");
  };
  const commit = async (...keys) => {
    await press(...keys);
    if (await screen() === "confirm") await press("Enter");
    await skip();
  };
  const visit = async kind => {
    const { network } = await save();
    const nodes = network.nodes.find(n => n.kind === network.current).next;
    assert(nodes.includes(kind));
    await doKeys(String(nodes.indexOf(kind) + 1), "Enter");
    assert.equal((await save()).network.current, kind);
  };
  const card = async (id, target) => {
    const { battle, history } = await save();
    const index = battle.hand.indexOf(id);
    assert(index >= 0, "Missing " + id + " in " + battle.hand);
    await press(String(index + 1), "Enter");
    if (target) {
      await expect("target");
      await press(String(battle.hand.filter(c => c && c !== id).indexOf(target) + 1), "Enter");
    }
    await skip();
    assert.equal((await save()).history.length, history.length + 1, "Could not play " + id);
  };
  const preset = async name => {
    await read('document.querySelector("[data-null-lab] header button").click()');
    await wait('document.querySelector("[data-null-lab] select")', "lab panel");
    await read('(() => { const lab = document.querySelector("[data-null-lab]"); const list = [...lab.querySelectorAll("select")].find(s => [...s.options].some(o => o.value === ' + JSON.stringify(name) + ')); list.value = ' + JSON.stringify(name) + '; list.dispatchEvent(new Event("change",{bubbles:true})); })()');
    await read('[...document.querySelectorAll("[data-null-lab] button")].find(el=>el.textContent === "Load preset").click()');
    await read('document.querySelector("[data-null-lab] header button").click()');
    await read(page + ".focus()");
    await idle();
  };
  const boot = async seed => {
    await expect("setup");
    await press("s");
    await wait("document.activeElement?.tagName === 'INPUT'", "seed field");
    await send("Input.insertText", { text: seed });
    await press("Enter");
    await expect("setup");
    await commit("Enter");
    await expect("battle");
    assert.equal((await save()).seed, seed);
  };
  const start = async () => {
    await press("n");
    await boot("BAL-0001");
  };
  const market = async (evidence = false) => {
    await expect("report");
    await doKeys("Enter");
    await expect("map");
    if (evidence) await shot("network");
    await visit("CACHE");
    const { stock } = await save();
    assert(stock.includes("CHECKSUM"));
    await doKeys(String(stock.indexOf("CHECKSUM") + 1), "Enter");
    await visit("MARKET");
    if (evidence) await shot("market");
    await commit("r");
    const items = (await save()).stock;
    await doKeys(String(items.indexOf("cell.sys") + 1), "Enter", "2", "Enter");
    await commit(String(items.indexOf("AMPLIFY") + 1), "Enter");
    assert.equal((await save()).slots[1].kind, "cell.sys");
    await doKeys("n");
  };
  const lose = async () => {
    await start();
    await commit(" ");
    await commit(" ");
    await expect("report");
    assert.equal((await save()).report.status, "HALTED");
    await shot("halted");
    await doKeys("Enter");
    await expect("complete");
    await recordRun("defeat");
  };
  const background = async () => {
    const checkpoint = await save();
    const tab = await devtools.send("Target.createTarget", { url: "about:blank" });
    try {
      await devtools.send("Target.activateTarget", tab);
      await wait("document.hidden", "background tab");
      await pause(500);
      assert.deepEqual(await save(), checkpoint);
    } finally {
      await devtools.send("Target.closeTarget", tab);
      await send("Page.bringToFront");
    }
    await wait("document.hasFocus() && !document.hidden", "focus");
    await wait(page + '.dataset.screen === "pause"', "pause after backgrounding");
    await pause(500);
    await expect("pause");
    assert.deepEqual(await save(), checkpoint);
    await shot("resume-" + location, 0);
    await press("Enter");
  };
  const concurrentRun = async previous => {
    await expect("complete");
    const muted = 'JSON.parse(localStorage.getItem("folio.null.settings.v1")).muted';
    const original = await read(muted);
    const tab = await devtools.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await devtools.send("Target.attachToTarget", { ...tab, flatten: true });
    try {
      await devtools.send("Page.navigate", { url: new URL("/null", base).href }, sessionId);
      await wait(page + '?.dataset.screen === "menu"', "second tab", sessionId);
      for (const type of ["keyDown", "keyUp"]) {
        await devtools.send("Input.dispatchKeyEvent", { type, key: "m", code: "KeyM", windowsVirtualKeyCode: 77 }, sessionId);
      }
      assert.equal(await devtools.evaluate(muted, sessionId), !original);
      for (const id of ["new", "start"]) {
        await devtools.evaluate('document.querySelector(\'[data-action="' + id + '"]\').click()', sessionId);
      }
      await wait(page + '?.dataset.screen === "battle"', "newer run", sessionId);
    } finally {
      await devtools.send("Target.closeTarget", tab);
      await send("Page.bringToFront");
    }
    await wait("document.hasFocus() && !document.hidden", "first tab");
    const newer = await save();
    assert.notEqual(newer.seed, previous.seed);
    await doKeys("r");
    await expect("battle");
    assert.match(await status(), /\. Save changed\. Memory only\. Reload\.$/);
    await press("v");
    assert.match(await status(), /\nSave changed\. Memory only\. Reload\.$/);
    await press("v");
    assert.deepEqual(await save(), newer);
    assert.equal(await read(muted), !original);
    await shot("stale-tab");
    await send("Page.reload");
    await ready();
    await doKeys("Enter");
    await expect("battle");
    assert.deepEqual(await save(), newer);
    assert.doesNotMatch(await status(), /Memory only/);
    assert.equal(await read(muted), !original);
    console.log("PASS stale tab preserves another run and its mute setting across reload");
  };
  const deepCircuit = async () => {
    await press("n","ArrowDown","ArrowRight","ArrowDown","ArrowLeft");
    await shot("deep-circuit");
    await boot("436");
    assert.equal((await save()).strain, "CIRCUIT");
    await card("c12");
    await card("c13");
    await commit("o");
    await doKeys("Enter");
    await visit("CACHE");
    const pick = async item => {
      const { stock } = await save();
      assert(stock.includes(item), item);
      return String(stock.indexOf(item) + 1);
    };
    await doKeys(await pick("LOOP"), "Enter");
    await visit("MARKET");
    await doKeys(await pick("square.sys"), "Enter", "5", "Enter");
    await doKeys("n");
    await visit("QUARANTINE");
    await card("c1");
    await card("c9");
    await commit(" ");
    await card("c8");
    await commit(" ");
    await resumeDuring("SEND", "battle", "o","1","Enter");
    assert.deepEqual((await save()).battle.hosts.map(h => h.payload !== "0"), [true, false]);
    await doKeys("o","1","Enter");
    await doKeys("Enter");
    await expect("inherit");
    await shot("inherit");
    await doKeys("a","Enter");
    await expect("market");
    await resumeDuring("BUY", "market", await pick("prism.sys"), "Enter", "4", "Enter");
    assert.equal((await save()).deck.at(-1).kind, "AMP*");
    await doKeys("n");
    await visit("LEECH");
    await commit(" ");
    await card("c21");
    await commit(" ");
    await card("c12");
    await commit("o");
    await doKeys("Enter");
    await visit("COMPILER");
    await commit("n");
    await press("c");
    await shot("root-found");
    await visit("ROOT");
    await press("5");
    await shot("root-loop");
    await press("Enter");
    await idle();
    assert.equal((await save()).battle.passes, 6);
    await commit(" ");
    await card("c12");
    await commit("o");
    await doKeys("Enter");
    await expect("complete");
    const result = await save();
    assert.equal(result.report.status, "ROOT ACCESS");
    assert.equal(result.stats.inherited, "A");
    assert.equal(result.battle.activations, 36);
    await shot("earned-root");
    await send("Page.reload");
    await ready();
    await doKeys("Enter");
    await expect("complete");
    assert.deepEqual(await save(), result);
    await recordRun("root");
    console.log("PASS DEEP, inherited copy A, bought a full circuit, unlocked ROOT and resumed the ending");
    return result;
  };
  try {
    await size(1440, 900);
    await send("Page.navigate", { url: new URL("/null", base).href });
    await ready();
    await standalone();
    const opacity = () => read("getComputedStyle(" + page + ").opacity");
    assert.equal(await opacity(), "0", "CRT replaces the raw canvas");
    await shot("terminal", 700);
    await click(320, 469);
    await boot("BAL-0001");
    for (const [w, h] of sizes) {
      await size(w, h);
      await wait(page + "?.clientWidth === " + w + " && " + page + ".clientHeight === " + h, "viewport");
      await shot("sieve-" + w + "x" + h);
    }
    await size(320, 568);
    await press("Escape");
    await expect("pause");
    await pause(250);
    await tap(174, 23);
    const list = 'document.querySelector("[data-null-controls][data-expanded]")';
    await wait(list, "text view");
    await expect("battle");
    assert.equal(await opacity(), "1", "Disabling CRT restores the raw canvas");
    assert.equal(await read(list + '.scrollWidth === ' + list + '.clientWidth'), true);
    assert.equal(await read('[...' + list + '.querySelectorAll("button")].every(el => el.offsetHeight >= 44)'), true);
    assert.match(await status(), /After play 24/);
    await shot("text-mode");
    await press("v");
    assert.equal(await read("!!" + list), false);
    assert.equal(await opacity(), "0", "CRT resumes after leaving the text view");
    assert.equal((await save()).history.length, 0);
    await size(390, 844);
    await pause(200);
    await tap(49, 682);
    await tap(49, 682);
    await idle();
    const saved = await save();
    assert.equal(saved.battle.base, "24");
    await background();
    await expect("battle");
    assert.deepEqual(await save(), saved);
    console.log("PASS switching tabs pauses the standalone run until explicit resume");
    await send("Page.reload");
    await ready();
    await press("Enter");
    await expect("battle");
    assert.deepEqual(await save(), saved);
    await tap(122, 682);
    await tap(122, 682);
    await idle();
    assert.equal((await save()).battle.mult, "3");
    await shot("touch-overload");
    await size(1440, 900);
    await commit("o");
    await market(true);
    await visit("KERNEL");
    for (const turn of [["c2","c21"],["c12","c19"],["c6","c9"],["c14","c4","c10","c11"],["c6","c2"]]) {
      for (const id of turn) await card(id);
      await commit(" ");
    }
    await card("c12");
    assert.match(await status(), /boost\.sys.*2 cycles/);
    await shot("kernel-lock");
    await doKeys("1", "Enter", "Enter");
    await commit(" ");
    await commit(" ");
    await card("c6");
    await card("c12");
    await shot("kernel-ready");
    await press("o","Enter");
    await idle();
    assert.equal((await save()).report.status, "INFECTED");
    assert.equal((await save()).stats.peak, "2808");
    await doKeys("Enter");
    await expect("complete");
    await shot("victory");
    await recordRun("kernel");
    console.log("PASS direct run, native keys, pointer, touch, reload and eight viewport sizes");
    await lose();
    console.log("PASS two missed cycles end the run");
    await size(390, 844);
    await press("n");
    await pause(300);
    await tap(270, 530);
    await pause(180);
    assert.equal(await read("document.activeElement?.tagName"), "INPUT");
    await send("Input.insertText", { text: "TOUCH" });
    assert.equal(await read("document.activeElement.value"), "TOUCH");
    const external = await devtools.send("Target.createTarget", { url: "about:blank" });
    try {
      await devtools.send("Target.activateTarget", external);
      await wait("document.hidden || !document.hasFocus()", "suspend while editing the seed");
    } finally {
      await send("Page.bringToFront");
      await devtools.send("Target.closeTarget", external);
    }
    await wait("document.hasFocus() && !document.hidden", "seed editor focus");
    assert.equal(await read("document.activeElement.value"), "TOUCH");
    await shot("seed-return");
    await press("Escape");
    await wait("document.activeElement === " + page + " && !document.querySelector('dialog[open]')", "seed editor cancellation");
    console.log("PASS standalone seed draft survives a tab switch and cancels cleanly");
    await boot("BAL-0001");
    await doKeys("1","Enter");
    await doKeys("2","Enter");
    await commit("o");
    await market();
    await visit("WATCHDOG");
    await card("c5", "c3");
    for (const id of ["c8","c19","c2"]) await card(id);
    await commit(" ");
    await card("c15", "c7");
    for (const id of ["c6","c12","c9"]) await card(id);
    await commit(" ");
    await tap(318, 351);
    await expect("routes");
    assert.deepEqual(await selected(), ["pick:1"]);
    await tap(318, 351);
    await press("Escape");
    await expect("battle");
    await tap(182, 351);
    assert.deepEqual(await selected(), ["pick:0"]);
    await tap(318, 351);
    assert.match(await status(), /DIRECT > B/);
    await press("Escape");
    await tap(182, 351);
    let confirmed = false;
    for (let i = 0; i < 20; i++) {
      await press("Tab");
      assert.deepEqual(await selected(), ["pick:0"]);
      if (await read("document.activeElement?.dataset.action === 'ok'")) {
        confirmed = true;
        break;
      }
    }
    assert(confirmed);
    await doKeys("Enter");
    assert.deepEqual((await save()).history.at(-1).hosts, ["A"]);
    await size(1440, 900);
    await shot("watchdog-one-copy");
    await doKeys("o","1","Enter");
    const migrated = await save();
    assert(!migrated.battle.source && migrated.battle.hosts.every(h => h.online));
    assert.equal(migrated.report.status, "MIGRATED");
    await doKeys("Enter");
    await expect("complete");
    await shot("watchdog-complete");
    await recordRun("watchdog");
    console.log("PASS two DIRECT sends without compiled links");
    const campaign = await deepCircuit();
    if (!production) {
      location = "lab";
      await send("Page.navigate", { url: new URL("/lab/null", base).href });
      await wait('document.querySelector("[data-null-lab] header button")', "lab");
      await ready();
      assert.equal(await save(), null);
      await preset("SCANNER FIXED");
      await press("3","Enter");
      await shot("scanner-guard");
      await doKeys("1","Enter");
      await doKeys("1","Enter");
      await doKeys("4","Enter");
      await doKeys(" ");
      await doKeys("1","Enter");
      await doKeys("4","Enter");
      await doKeys(" ");
      await doKeys("2","Enter");
      await doKeys("3","Enter");
      await commit("o");
      const a = await save();
      assert.equal(a.battle.base, "60");
      assert.equal(a.battle.mult, "10");
      assert.equal(a.credits, 128);
      await shot("scanner-600");
      await preset("MARKET");
      await commit("2", "Enter");
      await doKeys("4","Enter","2","Enter");
      const before = await save();
      await press("5","Enter","5");
      await shot("pack");
      await press("Escape");
      assert.deepEqual(await save(), before);
      await doKeys("5","Enter","5","Enter");
      const packed = await save();
      assert.equal(packed.deck.at(-1).kind, "CELL*");
      assert.equal(packed.credits, 16);
      await doKeys("n");
      await visit("COMPILER");
      await press("1","Enter","b");
      await shot("compiler");
      await press("s");
      await shot("simulation", 1200);
      await press("Escape");
      await doKeys("Enter");
      await doKeys("c","1","Enter","b","Enter");
      assert.equal((await save()).patches, 0);
      await preset("MIGRATION");
      await doKeys("2","Enter");
      await press("3","Enter");
      assert.deepEqual(await selected(), []);
      await press("a");
      assert.deepEqual(await selected(), ["pick:0"]);
      await press("b");
      assert.deepEqual(await selected(), ["pick:0","pick:1"]);
      await doKeys("Enter");
      const full = await save();
      assert.equal(full.battle.ram.length, 3);
      await press("5","Enter");
      assert.deepEqual(await save(), full);
      await shot("ram-full");
      await doKeys("4","Enter");
      await press("o");
      await shot("send");
      await press("5","Enter");
      assert.match(await status(), /Need 3 CPU/);
      assert.doesNotMatch(await status(), /After play/);
      await size(844, 390);
      await press("1");
      await shot("send-landscape");
      await tap(533, 306);
      assert.deepEqual(await selected(), ["pick:4"]);
      await size(1440, 900);
      await pause(200);
      await press("1","Enter");
      await shot("broadcast", 390);
      await idle();
      assert.deepEqual((await save()).battle.hosts.map(h => h.payload), ["144","144"]);
      await shot("two-hosts");
      console.log("PASS live lab A, B and C, refused a full-RAM FORK at no cost");
      await preset("EXTREME OVERFLOW");
      await press("3","Enter");
      await wait(page + '.dataset.busy === "true"', "overflow");
      const d = await save();
      assert.equal(d.battle.activations, 36);
      assert.equal(BigInt(d.battle.base) * BigInt(d.battle.mult), BigInt("37396835774521933824"));
      await background();
      await shot("overflow", 1750);
      await idle();
      assert.deepEqual(await save(), d);
      await commit("o");
      assert.equal((await save()).report.status, "ROOT ACCESS");
      await shot("root-access");
      await preset("EXTREME OVERFLOW");
      await doKeys("3","Enter");
      assert.equal((await save()).battle.mult, d.battle.mult);
      location = "run";
      assert.deepEqual(await save(), campaign);
      console.log("PASS live lab D, backgrounding, fast forward and save isolation");
      await send("Page.navigate", { url: new URL("/null", base).href });
      await ready();
      await doKeys("Enter");
    }
    await concurrentRun(campaign);
    assert.deepEqual(fail, []);
    return "PASS NULL_ in Chromium. Screenshots in " + out;
  } catch (error) {
    await shot("failed", 0).catch(() => {});
    console.error(await screen().catch(() => ""), await status().catch(() => ""), fail);
    throw error;
  }
}
