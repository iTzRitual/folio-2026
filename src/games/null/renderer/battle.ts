import { routes } from "../engine/legality";
import type { RunState } from "../engine/types";
import type { Controller } from "../input/controller";
import { board } from "./board";
import { footer } from "./elements";
import { hand } from "./hand";
import { impact } from "./impact";
import { circuit } from "./layout";
import { short, type Painter } from "./painter";
import { readout, selection, type Choice } from "./readout";

function transfer(p: Painter, ui: Controller, s: RunState, info: Choice) {
  const b = s.battle!;
  const m = p.portrait;
  const { mint, normal, dim } = p.colors;
  const offers = routes(s);
  const total = info.delivery === undefined ? "BLOCKED" : "DELIVER " + short(info.delivery) + " / " + short(b.threshold);
  const detail = info.detail;
  const x = m ? 20 : 468;
  const w = m ? 350 : 661;
  const pitch = m ? 46 : 54;
  const start = m ? 519 : 624;
  const top = m ? 497 : 586;
  p.rule(m ? 16 : 447, top - 4, m ? 358 : 1165);
  offers.forEach((route, i) => {
    const y = start + pitch * i;
    const valid = ui.peek(route.command).ok;
    const label = route.label + "   " + route.cost + " CPU";
    if (p.compact) {
      const cols = offers.length > 4 ? 3 : Math.min(offers.length, 2);
      const span = 1164 / cols;
      const cx = 448 + span * (i % cols + .5);
      const cy = offers.length <= 2 ? 675 : 631 + 110 * Math.floor(i / cols);
      if (ui.cursor === i) p.fill(cx - span / 2 + 8, cy - 43, span - 16, 86, mint);
      else p.box(cx - span / 2 + 8, cy - 42, span - 16, 84, dim);
      const color = ui.cursor === i ? p.colors.ink : valid ? mint : dim;
      p.center(route.label, cx, cy - 16, 29, color, true, span - 32);
      p.center(route.cost + " CPU", cx, cy + 18, 24, color);
      p.hit("pick:" + i, label + ". " + route.note, cx, cy, span - 4, 106);
      return;
    }
    if (ui.cursor === i) p.badge("> " + label, x + w / 2, y, w, m ? 33 : 42, m ? 15 : 23);
    else p.center(label, x + w / 2, y, m ? 15 : 23, valid ? normal : dim);
    p.hit("pick:" + i, label + ". " + route.note, x + w / 2, y, w, pitch);
  });
  const col = m ? 20 : 1184;
  const cy = m ? 711 : 639;
  if (p.compact) {
    p.center(total + "   /   " + detail, 1030, 808, 24, normal, true, 1146);
  } else {
    if (!m) p.text("SEND  /  PER HOST", col, cy - 33, 18, normal);
    if (!m || offers.length < 5) p.text(total, col, cy + (m ? -7 : 12), m ? 14 : 27, mint, "left", true, m ? 350 : 413);
    p.paragraph(detail, col, cy + (m ? 22 : 66), m ? 350 : 410, m ? 12.5 : 20, m ? 17 : 26, normal);
  }
  footer(p, [["back", m ? "Back" : "[Esc] Cancel"], ["next", m ? "Route" : "Next route"], ["ok", m ? "Send" : "[Enter] Send", info.ready]]);
}

export function battle(p: Painter, ui: Controller) {
  const s = ui.display!;
  const info = selection(ui, s);
  const g = circuit(p, info.send);
  readout(p, ui, s, info);
  board(p, ui, s, info, g);
  if (!ui.busy && ui.screen === "routes") transfer(p, ui, s, info);
  else hand(p, ui, s, info, g);
  if (ui.busy && ui.frame) impact(p, ui.frame, g);
}
