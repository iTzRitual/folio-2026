import type { NullAudio } from "../audio/index";
import { title } from "../content/catalog";
import { strains } from "../content/strains";
import type { CrtDisplay } from "../effects/crt";
import { payload } from "../engine/transaction";
import { currentNode } from "../network/graph";
import { nodeIntel } from "../renderer/network";
import type { Hit, Painter } from "../renderer/painter";
import { describeBattle, selection } from "../renderer/readout";
import { recovery } from "../renderer/report";
import { helpPage } from "./choices";
import type { Controller } from "./controller";
import styles from "./controls.module.css";

function announcement(ui: Controller, p: Painter, expanded: boolean) {
  const s = ui.state;
  const join = (...values: (string | null | undefined)[]) => values.filter(Boolean).join(expanded ? "\n" : ". ");
  if (ui.busy) return p.touch ? "Resolving. Tap Skip to see the result." : "Resolving. Enter skips the animation.";
  if (ui.screen === "boot") return "NULL. Connecting. Enter skips startup.";
  if (ui.screen === "confirm") return [ui.question?.title, ui.question?.detail].join(". ");
  if (ui.screen === "help") return helpPage(ui.page.page, p.touch).join(". ");
  if (ui.screen === "setup") {
    const route = ui.mode === "deep" ? "DEEP, two networks" : "SIGNAL, one network";
    return join(route + " · " + ui.strain, strains[ui.strain].summary, "Seed " + ui.seed);
  }
  if (ui.optionsList.length) {
    const option = ui.optionsList[ui.cursor]?.slice(1).join(", ");
    if (!expanded) return "NULL. " + ui.screen + ". " + option;
    if (ui.screen === "menu") return "You are a virus. Replicate to survive.";
    if (ui.screen === "pause" && s) return s.network.current + " · " + s.credits + " CR · Seed " + s.seed;
    return option;
  }
  if (!s) return "NULL";
  if (ui.screen === "log") return ui.logEntries.map(e => e.source + ". " + e.message).join(" ") || "No recent events.";
  if (ui.screen === "simulation" && ui.demo) return join("Simulation · " + ui.demo.topic, "No patches spent",
    ...ui.demo.steps.map(step => [step.source, step.detail, step.result].join(". ")));
  if (ui.screen === "map") {
    const name = currentNode(s).next[ui.cursor];
    const intel = nodeIntel(s, name);
    const goal = intel.spec && intel.spec.threshold + (intel.spec.migration ? " per host" : " payload") + " in " + intel.spec.cycles + " cycles";
    return join(name + " · " + intel.risk, goal, intel.rule, intel.reward, "Next " + intel.next.join(" or "));
  }
  if (ui.screen === "install") {
    const prior = s.slots[ui.cursor];
    return prior ? "Swap " + title(prior) + " for " + ui.offer + ". Recover the old process as a single-use function." : "Install " + ui.offer + " into an empty port.";
  }
  if (s.report && (ui.screen === "report" || ui.screen === "complete")) {
    const totals = ui.screen === "complete" ? ["Fights won " + s.stats.wins, "Cards played " + s.stats.cards,
      "Activations " + s.stats.activations, "Peak payload " + s.stats.peak] : [];
    return join(s.report.status, s.report.reason, "Payload " + payload(s.battle!) + " of " + s.battle!.threshold,
      ...s.battle!.hosts.map(h => "Host " + h.id + " stored " + h.payload + (h.online ? " online" : " offline")),
      ...totals, "Reward " + s.report.reward + " CR · Balance " + s.credits + " CR", "Seed " + s.seed,
      s.report.status === "HALTED" ? recovery(s) : "");
  }
  if (s.battle && (ui.screen === "battle" || ui.screen === "target" || ui.screen === "routes")) {
    const info = selection(ui, s);
    const route = info.route;
    const after = route ? route.cost + " CPU" + (info.delivery === undefined ? "" : ". Deliver " + info.delivery + " per host")
      : info.projected === undefined ? "" : "After play " + info.projected;
    const next = p.touch ? "" : info.primary === "release" ? "Enter to " + (info.send ? "choose a route" : "confirm overload") :
      info.primary === "end" ? "Enter to end cycle" : "";
    return join(describeBattle(s, expanded), info.receipt?.text, info.titleText, info.detail, after, next);
  }
  const choice = p.hits.find(hit => hit.id === "pick:" + ui.cursor);
  const cost = ui.screen === "patch" || ui.screen === "compiler"
    ? s.patches + " patches remaining. Each upgrade costs one patch."
    : s.credits + " credits";
  return [ui.screen, choice?.label, cost, ui.notice].filter(Boolean).join(". ");
}

function actionList(ui: Controller, hits: Hit[]) {
  const filtered = hits.filter(({ id }) => id !== "actions" &&
    (!id.startsWith("less:") && !id.startsWith("more:") || id.endsWith(":volume") || id.endsWith(":crt")));
  if (ui.optionsList.length) return filtered;
  const primary = ui.primary === "play" ? "ok" : ui.primary;
  const rank = ({ id }: Hit) => id === primary ? 0 : id.startsWith("pick:") ? 1 :
    id.startsWith("inspect") || id === "log" || id === "pause" ? 3 : 2;
  return filtered.sort((a, b) => rank(a) - rank(b));
}

export function bindSurface(canvas: HTMLCanvasElement, p: Painter, crt: CrtDisplay, ui: Controller, audio: NullAudio,
  enabled: () => boolean, redraw: () => void) {
  const controller = new AbortController();
  const { signal } = controller;
  const root = document.createElement("section");
  root.dataset.nullControls = "";
  root.setAttribute("aria-label", "NULL_ game controls");
  root.className = styles.commands;
  root.tabIndex = -1;
  const header = document.createElement("header");
  const name = document.createElement("span");
  const graphics = document.createElement("button");
  graphics.type = "button";
  graphics.dataset.action = "actions";
  graphics.textContent = "Graphics";
  header.append(name, graphics);
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.setAttribute("aria-atomic", "true");
  const controls = document.createElement("div");
  root.append(status, controls);
  canvas.parentElement!.append(root);
  canvas.setAttribute("aria-label", "NULL_ deckbuilder. Use arrows to select, Enter to confirm and Escape to go back. V for an action list. Tab for individual controls.");
  canvas.tabIndex = 0;
  p.touch = window.matchMedia("(pointer: coarse)").matches;
  let down: { x: number; y: number; id: string; pointer: number } | undefined;
  let openSeed = false;
  let expanded = false;
  let priorScreen = "";
  let previous = "";
  let buttons: HTMLButtonElement[] = [];

  const hit = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const point = crt.map((event.clientX - rect.x) / rect.width, (event.clientY - rect.y) / rect.height);
    return point ? p.find(point.x, point.y) : undefined;
  };

  function focusGame() {
    const target = expanded ? root : canvas;
    if (document.activeElement !== target) target.focus({ preventScroll: true });
    p.focus = "";
  }

  function toggleList() {
    expanded = !expanded;
    root.toggleAttribute("data-expanded", expanded);
    if (expanded) {
      root.prepend(header);
      root.scrollTop = 0;
      if (ui.screen === "pause") ui.action("back");
    } else header.remove();
    canvas.tabIndex = expanded ? -1 : 0;
    previous = "";
    audio.play(expanded ? "ui-confirm" : "ui-back");
    focusGame();
  }

  function run(action: string) {
    if (!enabled()) return;
    p.hover = "";
    if (action === "actions") toggleList();
    else {
      if (!expanded) focusGame();
      ui.action(action);
      if (expanded && action.startsWith("pick:")) {
        focusGame();
        root.scrollTop = 0;
      }
    }
    redraw();
  }

  canvas.addEventListener("pointermove", e => {
    if (!enabled() || down || e.pointerType === "touch") return;
    p.touch = false;
    const id = hit(e)?.id ?? "";
    if (p.hover !== id) {
      p.hover = id;
      canvas.style.cursor = id ? "pointer" : "default";
      ui.hover(id);
      redraw();
    }
  }, { signal });
  canvas.addEventListener("pointerleave", () => {
    if (p.hover) {
      p.hover = "";
      ui.hover("");
      redraw();
    }
  }, { signal });
  canvas.addEventListener("pointerdown", e => {
    if (!enabled() || !e.isPrimary || e.button !== 0) return;
    openSeed = false;
    p.touch = e.pointerType === "touch";
    audio.unlock();
    focusGame();
    const button = hit(e);
    if (!button) return;
    down = { id: button.id, x: e.clientX, y: e.clientY, pointer: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
  }, { signal });
  canvas.addEventListener("pointerup", e => {
    if (!down || down.pointer !== e.pointerId) return;
    const prior = down;
    down = undefined;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (Math.hypot(prior.x - e.clientX, prior.y - e.clientY) >= 18 || hit(e)?.id !== prior.id) return;
    if (prior.id === "seed") openSeed = true;
    else run(prior.id);
  }, { signal });
  canvas.addEventListener("click", () => {
    if (!openSeed) return;
    openSeed = false;
    run("seed");
  }, { signal });
  canvas.addEventListener("pointercancel", () => { down = undefined; }, { signal });
  canvas.addEventListener("lostpointercapture", () => { down = undefined; }, { signal });
  window.addEventListener("blur", () => { down = undefined; openSeed = false; }, { signal });

  window.addEventListener("keydown", event => {
    if (!enabled() || canvas.closest("[inert]") || event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input,textarea,select,[contenteditable=true],[data-null-lab]")) return;
    if (target instanceof Element && target !== document.body && target !== canvas && !root.contains(target)) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === "Tab" && (ui.screen !== "target" || ui.busy || root.contains(target as Node) ||
      (event.shiftKey ? ui.cursor === 0 : ui.cursor === ui.targets.length - 1))) return;
    p.touch = false;
    const button = target instanceof HTMLButtonElement && root.contains(target) ? target : null;
    if (event.repeat && !key.startsWith("Arrow")) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    audio.unlock();
    if (key === "v") run("actions");
    else if (button && (key === "Enter" || key === " ")) run(button.dataset.action!);
    else {
      if (!ui.keydown(key, event.shiftKey)) return;
      if (enabled()) focusGame();
      p.hover = "";
      redraw();
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true, signal });

  root.addEventListener("click", event => {
    const button = event.target;
    if (button instanceof HTMLButtonElement) {
      audio.unlock();
      run(button.dataset.action!);
    }
  }, { signal });
  controls.addEventListener("focusin", event => {
    const button = event.target;
    if (!expanded && button instanceof HTMLButtonElement) {
      p.focus = button.dataset.action!;
      redraw();
    }
  }, { signal });
  controls.addEventListener("focusout", () => {
    p.focus = "";
    if (!expanded) redraw();
  }, { signal });

  return {
    get expanded() { return expanded; },
    sync() {
      const signature = [ui.screen, ui.busy, ui.cursor, ui.page.manual, ui.page.page, ui.destination.join(","), ui.notice, ui.state?.seq, ui.saves.issue,
        ui.time === ui.entered ? ui.entered : 0, ...p.hits.map(hit => hit.id + "=" + hit.label)].join("|");
      if (previous === signature) return;
      previous = signature;
      const screen = ui.busy ? "resolving" : ui.screen;
      const context = (expanded ? "actions/" : "") + screen;
      if (context !== priorScreen) {
        priorScreen = context;
        if (expanded) {
          name.textContent = "NULL_ / " + screen.toUpperCase();
          root.scrollTop = 0;
        }
        if ((expanded || controls.contains(document.activeElement)) && enabled()) focusGame();
        controls.replaceChildren();
        buttons.length = 0;
      }
      const text = [announcement(ui, p, expanded), ui.saves.issue].filter(Boolean)
        .join(expanded ? "\n" : ". ").replace(/\.{2,}(?=\s|$)/g, ".");
      if (status.textContent !== text) status.textContent = text;
      let i = 0;
      const seen = new Set<string>();
      const current = expanded ? ui.optionsList[ui.cursor]?.[0] : undefined;
      for (const hit of expanded ? actionList(ui, p.hits) : p.hits) {
        if (seen.has(hit.id)) continue;
        seen.add(hit.id);
        const button = buttons[i] ?? document.createElement("button");
        button.type = "button";
        button.dataset.action = hit.id;
        button.textContent = hit.label.replace(/\.{2,}(?=\s|$)/g, ".");
        if (hit.id === current) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
        if (hit.id.startsWith("pick:")) {
          const index = Number(hit.id.slice(5));
          const pressed = ui.screen === "target" && ui.twin ? ui.destination.includes(ui.targets[index]) :
            ui.cursor === index && ui.primary === "play";
          button.setAttribute("aria-pressed", String(pressed));
        }
        else button.removeAttribute("aria-pressed");
        if (!buttons[i]) {
          controls.append(button);
          buttons.push(button);
        }
        i++;
      }
      while (buttons.length > i) buttons.pop()?.remove();
      canvas.dataset.screen = ui.screen;
      canvas.dataset.busy = String(ui.busy);
    },
    destroy() {
      controller.abort();
      root.remove();
      buttons = [];
      down = undefined;
      canvas.style.cursor = "";
      canvas.tabIndex = 0;
      delete canvas.dataset.screen;
      delete canvas.dataset.busy;
    },
  };
}
