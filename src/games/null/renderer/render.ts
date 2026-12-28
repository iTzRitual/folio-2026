import { nodeArt } from "../content/glyphs";
import type { Frame } from "../effects/timeline";
import type { Controller } from "../input/controller";
import type { Screen } from "../input/choices";
import { battle } from "./battle";
import { compiler } from "./compiler";
import { cardFace, footer, titleStrip } from "./elements";
import { inspect, reactionLog } from "./inspect";
import { chip, market } from "./market";
import { map } from "./network";
import { clamp, hash, out, pad, type Painter } from "./painter";
import { complete, inherit, report } from "./report";
import { boot, confirmDialog, help, menu } from "./terminal";

const draw: Record<Screen, (p: Painter, ui: Controller) => void> = {
  boot, menu, setup: menu, settings: menu, pause: menu, help, confirm: confirmDialog, log: reactionLog, inspect,
  battle, target: battle, routes: battle, map, market, cache: market, install: market, rewire: market,
  compiler, patch: compiler, simulation: compiler, report, inherit, complete,
};

export function rendering(ui: Controller): Screen {
  if (ui.busy && ui.frame?.event.snapshot) return "battle";
  return ui.screen;
}

function replayStep(p: Painter, frame: Frame) {
  const { event, to, u } = frame;
  const m = p.portrait, x = p.w / 2;
  const { mint, normal, dim } = p.colors;
  const node = to.network.current;
  const tag = "REPLAY  /  " + to.seed;
  titleStrip(p, tag, m ? 24 : 197, m ? 105 : 133, m ? 342 : 1286, m ? 14 : 23);
  const resident = to.slots.find(chip => chip?.id === event.id);
  const card = event.card ?? to.deck.find(item => item.id === event.id);
  const scale = p.reduced ? 1 : .84 + .16 * out(u * 3);
  p.at(x, m ? 330 : 402, scale, () => {
    if (card) cardFace(p, card, 0, true);
    else if (resident) chip(p, resident, true);
    else p.glyph(nodeArt[node], 0, 0, m ? 20 : 32, mint);
  });
  p.center(event.kind.toUpperCase() + "   /   " + node, x, m ? 527 : 607, m ? 18 : 32, mint, true, p.w * .91);
  p.paragraph(event.source + "   " + event.message, x, m ? 578 : 668, p.w * .86, m ? 14 : 23, m ? 22 : 32, normal, "center");
  p.center("STEP " + pad(event.action) + "   /   " + to.credits + " CR   /   " + to.deck.length + " CARDS", x, m ? 700 : 774, m ? 13 : 21, dim);
}

function wipe(p: Painter, age: number, width: number) {
  const size = p.h / 15;
  for (let i = 0; i < 15; i++) {
    const t = out(clamp((age - hash(i) * 55) / 170));
    if (t >= 1) continue;
    const x = t * width;
    const y = size * i;
    p.fill(x, y, width - x, size + 1);
    p.fill(x, y, p.portrait ? 2 : 5, size - 1, p.colors.faint);
  }
}

export function paint(p: Painter, ui: Controller, low: boolean, screenAge: number) {
  const { reduced, contrast, speed, muted } = ui.settings;
  const screen = rendering(ui);
  p.begin(ui.time / 1000, reduced, contrast, low);
  if (ui.busy && ui.playback?.replay && ui.frame && !ui.frame.event.snapshot) replayStep(p, ui.frame);
  else draw[screen](p, ui);
  if (ui.busy) {
    p.hits.length = 0;
    if (ui.playback?.replay && ui.frame) p.fill(0, 0, p.w * ui.frame.progress, p.portrait ? 2 : 4, p.colors.mint);
    const m = p.portrait;
    const losing = ui.frame?.event.kind === "lose";
    p.fade(losing && !p.focus && !p.hover ? .65 : 1, () => footer(p,
      [["pause", m ? "Pause" : "[Esc] Pause"], ["mute", muted ? "Unmute" : m ? "Mute" : "[M] Mute"],
        ["skip", m ? "Skip" : "[Enter] Skip", !losing]], ["report", "inherit", "complete"].includes(screen)));
  }
  if (!reduced && speed && screenAge * speed < 225 && !ui.busy &&
    !["boot", "target", "routes", "confirm", "pause", "battle"].includes(screen)) {
    const terminal = !p.portrait && (screen === "setup" || screen === "menu");
    wipe(p, screenAge * speed, terminal ? 808 : p.w);
  }
  if (ui.saves.issue && !["boot", "menu", "setup", "settings", "pause"].includes(screen)) {
    const m = p.portrait;
    p.badge("! " + ui.saves.issue, p.w / 2, m ? 11 : 17, m ? 301 : 512, m ? 16 : 24, m ? 11 : 17);
  }
  p.margins();
}
