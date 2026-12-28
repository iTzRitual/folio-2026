import { nodeArt } from "../content/glyphs";
import { encounterSpec, isProtocol, type NodeKind } from "../content/protocols";
import type { Node, RunState } from "../engine/types";
import type { Controller } from "../input/controller";
import { currentNode, isInheritedNetwork } from "../network/graph";
import { grid, phage, pointAlong, pulse } from "./art";
import { footer, header, row } from "./elements";
import { ease, pad, short, type Painter, type Point } from "./painter";

const contact = .96;

export function nodeIntel(s: RunState, kind: NodeKind) {
  const spec = isProtocol(kind) ? encounterSpec(kind, isInheritedNetwork(s), s.mode === "signal" && (s.rules ?? 1) >= 3) : null;
  const exits = s.network.nodes.find(n => n.kind === kind)!.next;
  const finish = spec?.migration && s.mode === "deep" && s.network.number === 4 ? "INHERIT A / B" : "RUN REPORT";
  const rule = spec?.rule ?? (kind === "COMPILER" ? "Choose two permanent upgrades. Unused patches expire on exit." :
    kind === "MARKET" ? "Buy functions or install processes. Replacing a chip recovers one use." :
    "Recover one of three functions for free. Skip to keep your deck lean.");
  const outcome = kind === "CACHE" ? "1 function" : kind === "MARKET" ? "6 offers" : "2 patches";
  return {
    spec, rule, risk: spec?.risk ?? (kind === "CACHE" ? "UNGUARDED" : "SAFE NODE"),
    next: exits.length ? exits : [finish], reward: spec ? "+" + spec.reward + " CR" : outcome,
    after: (s.credits + (spec?.reward ?? 0)) + " CR",
  };
}

function info(p: Painter, s: RunState, selected: NodeKind) {
  const { mint, normal, dim } = p.colors;
  const { spec, risk, rule, next, reward, after } = nodeIntel(s, selected);
  const target = spec?.migration ? "PER HOST" : "PAYLOAD";
  if (p.portrait) {
    p.rule(16, 535, 358);
    p.text(selected, 18, 563, 20, mint, "left", true, 232);
    p.badge(risk, 313, 563, 120, 23, 12);
    const line = spec ? target + " " + short(spec.threshold) + " / " + spec.cycles + " CYCLES" : "FREE ACCESS";
    p.text(line, 18, 595, 13, mint, "left", true, 222);
    p.text(reward, 371, 595, 13, mint, "right", true);
    p.paragraph(rule, 18, 626, 350, 13.5, 18, normal);
    p.text("AFTER CLEAR   " + after, 18, 708, 12.5, normal);
    p.text("NEXT > " + next.join(" / "), 18, 737, 13.5, mint, "left", true, 349);
    return;
  }
  p.text(selected, 52, 234, 32, mint, "left", true, 303);
  p.badge(risk, 202, 285, 301, 34, 20);
  row(p, spec ? target : "ENTRY", spec ? short(spec.threshold) : "FREE", 349);
  row(p, spec ? "CYCLES" : "RISK", spec ? pad(spec.cycles) : "NONE", 390);
  row(p, spec ? "REWARD" : "CONTAINS", reward, 431);
  row(p, "AFTER CLEAR", after, 472);
  p.rule(48, 513, 308);
  p.text(spec ? "PROTOCOL" : "ACCESS", 52, 550, 20, mint, "left", true);
  p.paragraph(rule, 52, 585, 302, p.compact ? 21 : 18, 25, normal);
  p.rule(48, 697, 308);
  p.text("NEXT ROUTES", 52, 731, 18, dim, "left", true);
  next.forEach((value, i) => p.text("-> " + value, 52, 765 + i * 31, 19, mint, "left", true, 304));
  p.key("inspect", "[I] Inspect", 123, 888, 151);
  p.key("log", "[L] Log", 281, 888, 146);
}

function direction(a: Point, b: Point, m: boolean): Point[] {
  const [x, y] = a, [xx, yy] = b;
  const d = Math.sign(m ? xx - x : yy - y);
  if (m) {
    const start: Point = [x, y + 59], end: Point = [xx, yy - 34];
    if (!d) return [start, end];
    const mid = (y + yy) / 2 + 12;
    const k = Math.min(7, Math.abs(xx - x) / 3);
    return [start, [x, mid - k], [x + d * k, mid], [xx - d * k, mid], [xx, mid + k], end];
  }
  if (!d) return [[x + 82, y], [xx - 82, yy]];
  const mid = (x + xx) / 2;
  const k = Math.min(53, Math.abs(yy - y) / 3);
  return [[x + 82, y], [mid - k, y], [mid, y + k * d], [mid, yy - k * d], [mid + k, yy], [xx - 82, yy]];
}

function selectedRoute(p: Painter, points: Point[], travel?: number) {
  const { mint, white } = p.colors;
  const m = p.portrait;
  const moving = travel !== undefined;
  p.fade(moving ? .28 : .19, () => p.line(points, mint, m ? 4 : 9));
  p.line(points, mint, m ? 1.65 : 3.2);
  if (moving && !p.reduced) {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    }
    pulse(p, points, Math.min(.999, travel / contact), m ? 10 : 24, length / (m ? 235 : 418));
  } else {
    const t = p.reduced || p.low ? .53 : .1 + .8 * (p.time * .8 % 1);
    p.center(m ? "v" : ">>", ...pointAlong(points, t), m ? 14 : 19, white);
  }
}

export function map(p: Painter, ui: Controller) {
  const s = ui.display!;
  const { mint, normal, white, dim, line, faint, bg } = p.colors;
  const { nodes, current, visited, number } = s.network;
  const origin = currentNode(s);
  const f = ui.busy && ui.frame?.event.kind === "visit" ? ui.frame : undefined;
  const selected = f?.to.network.current ?? origin.next[Math.min(ui.cursor, origin.next.length - 1)];
  const destination = nodes.find(n => n.kind === selected)!;
  const m = p.portrait;
  const pathCount = Math.max(1, ...nodes.map(node => node.column));
  const subtitle = f ? "CONNECTING · " + selected :
    m ? "NET " + pad(number) + "   /   " + s.credits + " CR" + (s.stats.inherited ? "   /   COPY " + s.stats.inherited : "") :
    s.stats.inherited ? "COPY " + s.stats.inherited + " ONLINE   /   OTHER BRANCH ARCHIVED" : "SELECT A ROUTE";
  header(p, s, "NETWORK MAP", subtitle);
  const geometry = new Map<NodeKind, Point>();
  const possible = new Set([current]);
  const count = (node: Node) => nodes.filter(n => n.column === node.column).length;
  for (const n of nodes) {
    if (possible.has(n.kind)) n.next.forEach(k => possible.add(k));
    const total = count(n);
    const offset = n.row - (total - 1) / 2;
    const col = n.column / pathCount;
    const at: Point = m ? [195 + offset * (total === 3 ? 121 : 166), 130 + col * 343]
      : [541 + col * 977, (p.compact ? 426 : 448) + offset * (total === 3 ? 242 : 272)];
    geometry.set(n.kind, at);
  }
  if (!p.low) grid(p, m ? 36 : 463, m ? 114 : 137, m ? 326 : 1127, m ? 382 : 670, m ? 27 : 73);
  for (const node of nodes) {
    for (const key of node.next) {
      const connected = node.kind === current;
      if (connected && key === selected) continue;
      const next = node.kind === selected;
      const used = visited.includes(node.kind) && visited.includes(key);
      const points = direction(geometry.get(node.kind)!, geometry.get(key)!, m);
      const color = f ? line : used ? dim : connected || next ? normal : !possible.has(node.kind) ? line : faint;
      p.line(points, color, m ? 1 : 1.55, connected || used ? [] : m ? [2, 4] : [5, 6]);
      points.slice(1, -1).forEach(pt => p.center("+", ...pt, m ? 8 : 13, color));
      if (!f && (connected || next)) {
        const t = !p.reduced && !p.low ? p.time * .41 % 1 : .53;
        p.center(m ? "." : ">", ...pointAlong(points, t), m ? 14 : 19, normal);
      }
    }
  }
  selectedRoute(p, direction(geometry.get(current)!, geometry.get(selected)!, m), f?.u);
  for (const node of nodes) {
    const kind = node.kind;
    const [x, y] = geometry.get(kind)!;
    const next = origin.next.indexOf(kind);
    const here = kind === current, focus = kind === selected;
    const forward = destination.next.includes(kind);
    const past = visited.includes(kind);
    const locked = !past && !possible.has(kind);
    const color = focus || here ? mint : f ? faint : next >= 0 || forward ? normal : locked ? faint : dim;
    const prefix = next >= 0 ? "[" + "ABC"[next] + "] " : here ? "> " : past ? "[+] " : locked ? "[X] " : "";
    const label = prefix + (kind === "ORIGIN" ? "YOU" : kind);
    const size = m ? 7.3 : 16.3;
    const width = m ? 102 : 193, height = m ? 63 : 154;
    p.fill(x - width * .422, y - height * .44, width * .844, height * .88, bg);
    if (here) phage(p, x, y, m ? .133 : .303);
    else p.glyph(nodeArt[kind], x, y, size, focus ? white : color, size * .864, focus || next >= 0);
    if (locked) p.center("X", x, y, m ? 23 : 48, faint);
    if (!m) {
      p.center("+-------+", x, y - 69, 14, color);
      p.center("+-------+", x, y + 69, 14, color);
      for (const j of [-1, 1]) p.center("|", x + j * 82, y, 35, color, false);
    }
    const cy = y + (m ? 42 : 99);
    const w = Math.min(m ? count(node) === 3 ? 117 : 154 : 269, label.length * (m ? 7.5 : 12.4) + (m ? 11 : 24));
    if (focus) {
      const spread = p.reduced || f ? 0 : (1 - ease((ui.time - ui.selectedAt) / 132)) * (m ? 7 : 20);
      const arrival = f && !p.reduced && f.u >= contact;
      p.corners(x, y, width + spread, height + spread, arrival ? white : mint, m ? 6 : 13, f ? m ? 2 : 3 : undefined);
      p.badge(label, x, cy, w, m ? 18 : 29, m ? 12 : 20, arrival ? white : mint);
    } else {
      p.fill(x - w / 2, cy - (m ? 8 : 15), w, m ? 16 : 30);
      p.center(label, x, cy, m ? 12 : 20, color, true, w - 3);
    }
    if (next >= 0 && !f) {
      const details = nodeIntel(s, kind);
      p.hit("pick:" + next, label + ". " + details.risk + ". " + details.rule + " " + details.reward + ". Next " +
        details.next.join(" or "), x, y + (m ? 8 : 19), width, height + (m ? 20 : 39));
    }
  }
  info(p, s, selected);
  if (!f) footer(p, [["prev", m ? "Previous" : "[Up] Previous"], ["next", m ? "Next" : "[Down] Next"], ["ok", m ? "Connect" : "[Enter] Connect", true]]);
}
