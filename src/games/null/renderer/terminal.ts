import type { ProcessName, Resident } from "../content/catalog";
import { strains } from "../content/strains";
import type { Controller } from "../input/controller";
import { helpPage, helpPages } from "../input/choices";
import { banner, grid, phage, pulse } from "./art";
import { cardFace, footer, titleStrip } from "./elements";
import { meter, out, pad, type Painter, type Point } from "./painter";

function terminals(p: Painter, ports: readonly (Resident | ProcessName | null)[], cx: number, cy: number, width: number, height: number) {
  const { faint, normal, line, mint } = p.colors;
  const scale = width / 700;
  const online = ports.flatMap((port, i) => port ? [i] : []);
  const beat = p.time / 3;
  const active = online.length ? online[Math.floor(beat) % online.length] : -1;
  p.at(cx, cy, scale, () => {
    const h = Math.min(646, height / scale);
    const body = Math.min(1.38, h / 420);
    if (!p.low) grid(p, -325, -h / 2 + 5, 654, h, 42);
    p.corners(0, 0, 660, h, faint, 19, 2);
    for (let n = 0; n < 6; n++) {
      const row = n % 3;
      const side = n < 3 ? -1 : 1;
      const y = (row - 1) * (h * .33);
      const end = (row === 0 ? 146 : row === 1 ? 83 : 175) * body;
      const path: Point[] = [[330 * side, y], [(row === 1 ? 201 : 275) * side, y], [end * side, y * .63]];
      p.line(path, ports[n] ? faint : line, 2, [4, 6]);
      p.center("+", ...path[1], 19, ports[n] ? normal : faint);
      p.center("[" + pad(n + 1) + "]", side * 307, y - 22, 17, ports[n] ? mint : normal);
      if (ports[n]) p.center("#", side * 80 * body, (row - 1) * 20 * body, 17 * body, mint);
      if (n === active && !p.reduced && !p.low) pulse(p, path, beat % 1 * 3, 15, row === 1 ? .75 : .48);
    }
    phage(p, 0, 0, body);
  });
}

function signal(p: Painter, ui: Controller) {
  const m = p.portrait;
  const saved = ui.screen === "menu" && ui.optionsList[ui.cursor]?.[0] === "continue";
  const ports = saved && ui.state ? ui.state.slots : strains[ui.strain].ports;
  terminals(p, ports, m ? 195 : 1191, m ? 282 : 466, m ? 286 : 735, m ? 212 : 642);
}

function frame(p: Painter, status: string, right: string) {
  const { normal, dim } = p.colors;
  const left = p.portrait ? 19 : 61;
  const cy = p.portrait ? 35 : 60;
  const size = p.portrait ? 12 : 19;
  p.text(status, left, cy, size, normal, "left", true, p.w * .58);
  p.text(right, p.w - left, cy, size, dim, "right", true, p.w * .38);
  p.rule(left, cy + size * 1.52, p.w - left * 2);
}

export function boot(p: Painter, ui: Controller) {
  const { mint, white, dim, bg } = p.colors;
  const age = ui.age * ui.settings.speed;
  const m = p.portrait;
  const x = m ? 30 : 225;
  const y = m ? 465 : 330;
  const text = ["POST  /  RESIDENT MEMORY      OK", "BUS   /  VOLATILE BANKS       OK", "LINK  /  SIGNAL DETECTED", "WARN  /  UNAUTHORIZED PROCESS", "EXEC  /  NULL_"];
  const size = m ? 15 : 30;
  p.fill(0, 0, p.w, p.h, bg);
  if (age < 160) {
    const w = out(age / 160) * p.w;
    p.fill((p.w - w) / 2, p.h / 2, w, 2, white);
  } else {
    const elapsed = age - 160;
    const interval = 183;
    p.fade(out((elapsed - 3 * interval) / 220), () => signal(p, ui));
    text.forEach((value, i) => {
      const length = Math.floor((elapsed - i * interval) * .22);
      if (length > 0) p.text(value.slice(0, length) + (length < value.length ? "_" : ""),
        x, y + size * i * 1.72, size, i < 2 ? dim : mint, "left", i >= 3);
    });
  }
  p.key("skip", "[Enter] Skip", p.w / 2, p.h - (m ? 47 : 67), m ? 140 : 200);
}

function list(p: Painter, ui: Controller, x: number, y: number, width: number, pitch: number, size: number) {
  const { normal, mint, ink, white, dim } = p.colors;
  const m = p.portrait;
  const options = ui.optionsList;
  options.forEach(([id, label, value], i) => {
    const cy = y + i * pitch;
    const active = ui.cursor === i;
    const color = active ? ink : value ? normal : mint;
    const split = value !== undefined && id !== "seed";
    const side = m ? 45 : Math.max(62, 39 / p.sx);
    const h = Math.max(pitch - 13, size + 8);
    if (active) {
      p.fill(x, cy - h / 2, width, h, mint);
      const shift = p.reduced ? 0 : (1 - out((ui.time - ui.selectedAt) / 121)) * 14;
      p.text(">", x + size * .52 - shift, cy, size, ink, "left", true);
    }
    p.text(label, x + size * 1.69, cy, size, color, "left", true, width * (value ? .48 : .88));
    if (value) {
      const mid = x + width - width * (m ? .234 : .203);
      const long = id === "seed";
      const offset = width * (m ? .234 : .203) - side / 2;
      const field = long ? width * .63 : offset * 2 - size * 1.25;
      if (split) {
        p.hit(id, label + ", " + value, mid, cy, width * (m ? .468 : .406) - side * 2, pitch);
        for (const [prefix, letter, k] of [["less:", "<", -1], ["more:", ">", 1]] as const) {
          const cx = mid + k * offset;
          const hit = prefix + id;
          p.center(letter, cx, cy, size * 1.05, active ? ink : p.hover === hit ? white : dim);
          p.hit(hit, (k < 0 ? "Decrease " : "Increase ") + label, cx, cy, side, pitch - 1);
        }
      }
      p.text(value, long ? x + width - size : mid, cy, size * .96, active ? ink : white, long ? "right" : "center", true, field);
    }
    const w = split ? width * (m ? .53 : .59) : width;
    p.hit(id, value ? label + ", " + value : label, x + w / 2, cy, w, pitch);
  });
}

function home(p: Painter, ui: Controller) {
  const { mint, normal, dim } = p.colors;
  const m = p.portrait;
  const s = ui.state;
  const setup = ui.screen === "setup";
  const progress = p.reduced || !ui.settings.speed ? 1 : out(ui.age * ui.settings.speed / 610);
  const x = m ? 36 : 133;
  const w = m ? 318 : 630;
  frame(p, "NULL_  /  TERMINAL", ui.options.lab ? "LAB    [01]" : "LOCAL    [01]");
  if (!setup || !m) signal(p, ui);
  if (setup) {
    p.text("NEW RUN", x, m ? 121 : 192, m ? 32 : 56, mint, "left", true);
    const deep = ui.mode === "deep";
    const route = deep ? "DEEP  /  2 NETWORKS" : "SIGNAL  /  1 NETWORK";
    const loadout = ui.cursor === 2 || (ui.strain !== "CLASSIC" && ui.cursor !== 1);
    p.text(route + "  /  " + ui.strain, x, m ? 180 : 257, m ? 16 : 24, normal, "left", true, w);
    p.paragraph(loadout ? strains[ui.strain].summary : deep
      ? "Migrate to a second network. Choose which copy inherits the run and fight for root access."
      : "Build your first chain. Branch through security or a free cache. Face Kernel or Watchdog in 5-10 minutes.",
    x, m ? 220 : 305, w, m ? 14 : p.compact ? 23 : 21, m ? 21 : 28, normal);
  } else {
    banner(p, "NULL_", x + w / 2, m ? 121 : p.compact ? 231 : 266, w, progress);
    p.text("You are a virus. Replicate to survive.", x, m ? 415 : p.compact ? 363 : 405, m ? 13.5 : 26, mint, "left", true, w);
  }
  const pitch = m ? 53 : p.compact ? setup ? 82 : 90 : 62;
  const start = m ? setup ? 371 : 462 : setup ? 465 : p.compact ? 452 : 493;
  list(p, ui, x, start, w, pitch, m ? 16 : p.compact ? 30 : 27);
  const id = ui.optionsList[ui.cursor]?.[0];
  const info = id === "continue" && s ? s.mode.toUpperCase() + "  /  " + (s.battle?.protocol ?? s.network.current) + "  /  " + s.seed :
    setup ? "Same seed, route and strain replay the run." : "A ROGUELIKE DECKBUILDER";
  const bottom = m ? 748 : p.compact ? 876 : 826;
  if (m || !p.compact) {
    p.text(ui.saves.issue || info, x, bottom, m ? 12 : 19, ui.saves.issue ? mint : dim, "left", true, w);
    p.rule(x, bottom + (m ? 25 : 31), w);
    p.text(m || p.touch ? "Tap a command" : "[Up / Down] Select    [Enter] Confirm", x, bottom + (m ? 52 : 60), m ? 12 : 18, normal);
    p.key("mute", ui.settings.muted ? "[M] Silent" : "[M] Audio", x + w - (m ? 47 : 66), bottom + (m ? 52 : 60), m ? 96 : 145);
  } else p.center(ui.saves.issue || info, 1191, bottom - 27, 21, ui.saves.issue ? mint : normal, true, 747);
}

function options(p: Painter, ui: Controller) {
  const { mint, normal, dim } = p.colors;
  const m = p.portrait;
  const prefs = ui.screen === "settings";
  const label = prefs ? "SETTINGS" : "PAUSED";
  const s = ui.state;
  frame(p, "NULL_  /  " + label, ui.options.lab ? "LAB" : "LOCAL");
  const x = m ? 22 : 173;
  const start = m ? 222 : p.compact ? 156 : 241;
  const pitch = m ? 56 : p.compact ? 84 : 62;
  if (!p.compact) p.text(label, x, m ? 139 : 154, m ? 34 : 51, mint, "left", true);
  if (!m) {
    if (prefs) {
      const amount = ui.settings.crt;
      p.corners(1243, 440, 433, 461, dim, 23);
      phage(p, 1243, 440, 1);
      p.center("PHOSPHOR   " + meter(amount, 10), 1243, 734, 22, mint);
      p.center("VOLUME     " + meter(ui.settings.muted ? 0 : ui.settings.volume, 10), 1243, 781, 22, normal);
    } else {
      terminals(p, s?.slots ?? [], 1240, 432, 515, 460);
      if (s) {
        p.center((s.battle?.protocol ?? s.network.current) + "  /  " + s.mode.toUpperCase(), 1240, 746, 25);
        p.center("SEED  " + s.seed, 1240, 788, 21, normal, false);
      }
    }
  }
  list(p, ui, x, start, m ? 346 : 690, pitch, m ? 15.5 : p.compact ? 29 : 26);
  const current = ui.optionsList[ui.cursor]?.[0];
  const hint = current === "echoes" ? "Brief CRT signal after returning to the desktop." :
    current === "reduced" ? "Keep reaction labels. Remove travel and flicker." :
    current === "speed" ? "1x, 2x or instant resolution." : prefs ? "Settings are saved on this device." : "Progress is saved after every command.";
  if (!p.compact) {
    p.rule(x, m ? 728 : 818, m ? 346 : 690);
    p.paragraph(ui.saves.issue || hint, x, m ? 760 : 862, m ? 346 : 759, m ? 13 : 20, m ? 21 : 28, normal);
  }
}

export function menu(p: Painter, ui: Controller) {
  if (ui.screen === "menu" || ui.screen === "setup") home(p, ui);
  else options(p, ui);
  if (p.portrait) p.key("actions", "Actions", 212, 34, 84, false, 13);
  else p.key("actions", "[V] Action list", 840, 59, 265, false, p.compact ? 24 : 19);
}

export function confirmDialog(p: Painter, ui: Controller) {
  const m = p.portrait;
  const { mint, normal, dim } = p.colors;
  const q = ui.question!;
  frame(p, "NULL_  /  CONFIRM", "AWAITING INPUT");
  const w = m ? 321 : 836;
  const x = (p.w - w) / 2;
  const y = m ? 253 : 305;
  p.corners(p.w / 2, y + 145, w + (m ? 18 : 166), m ? 391 : 490, dim);
  p.center(q.title, p.w / 2, y, m ? 23 : 43, mint, true, w);
  p.rule(x, y + 55, w);
  p.paragraph(q.detail, p.w / 2, y + 105, w - 24, m ? 15 : 25, m ? 23 : 38, normal, "center");
  p.key("back", m ? "Go back" : "[Esc] Go back", x + w * .23, y + 270, w * .45, false, m ? 14 : 24);
  p.key("ok", (m ? "" : "[Enter] ") + q.yes, x + w * .73, y + 270, w * .54, true, m ? 15 : 23);
}

export function help(p: Painter, ui: Controller) {
  const { normal, mint } = p.colors;
  const m = p.portrait;
  const n = ui.page.page;
  const [id, label, first, second] = helpPage(n, p.touch);
  frame(p, "NULL_  /  HOW TO PLAY", id + " / " + pad(helpPages.length));
  const left = m ? 27 : 159;
  p.text(label, left, m ? 111 : 215, m ? 24 : 47, mint, "left", true, m ? 336 : 856);
  const cx = m ? 195 : 1235;
  const top = m ? 254 : 452;
  p.at(cx, top, m ? .8 : 1.5, () => {
    const card = (x: number, kind: CardKind, i: number) => p.at(x, 0, 1, () => cardFace(p, { kind, id: "" }, i));
    if (n === 5) {
      card(-105, "LOOP", 1);
      card(105, "FUSE", 2);
    } else if (n >= 4) {
      phage(p, 0, 0, .66);
      if (n === 4) for (const side of [-1, 1]) {
        p.center(side === 1 ? "[B]" : "[A]", 176 * side, 1, 21);
        pulse(p, [[28 * side, 0], [144 * side, 0]], p.time * .77 % 1.42);
      }
    } else {
      card(-105, (["INJECT", "GUARD", "FORK", "BRIDGE"] as const)[n], 1);
      card(105, (["AMPLIFY", "FLUSH", "AMPLIFY", "CELL*"] as const)[n], 2);
    }
  });
  const w = m ? 336 : 702;
  const y = p.paragraph(first, left, m ? 401 : 337, w, m ? 15 : 26, m ? 22 : 38, normal);
  p.paragraph(second, left, y + (m ? 24 : 32), w, m ? 15 : 26, m ? 22 : 38, mint);
  titleStrip(p, meter((n + 1) / helpPages.length, helpPages.length), left, m ? 706 : 781, w, m ? 17 : 24);
  footer(p, [["back", m ? "Close" : "[Esc] Close"], ["prev", "Previous"], ["next", n === helpPages.length - 1 ? "Done" : "Next", true]], true);
}

type CardKind = Parameters<typeof cardFace>[1]["kind"];
