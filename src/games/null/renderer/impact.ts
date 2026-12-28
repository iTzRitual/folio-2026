import { firstDebit, type Frame } from "../effects/timeline";
import { pointAlong, pulse, sparks } from "./art";
import type { Circuit } from "./layout";
import { clamp, ease, hash, lerp, out, type Painter, type Point } from "./painter";

function isolate(p: Painter, f: Frame, g: Circuit) {
  const b = f.before!;
  const side = b.intent.side ? 1 : -1;
  const path = g.link(f.event.port!);
  const x = path[1][0] - side * (p.portrait ? 1 : 16);
  const h = g.pitch * 2.71, size = p.portrait ? 8 : 17;
  const cells = Math.ceil(h / size);
  const top = g.y + h / 2;
  const sweep = f.followUp ? 1 : out(f.u / f.contact);
  for (let i = 0; i < cells * sweep; i++) {
    p.center(p.portrait ? "|" : i % 2 ? "##" : "||", x, top - size * i, size, i >= (sweep * cells - 2) ? p.colors.white : p.colors.mint);
  }
  for (const id of b.intent.targets) {
    if (!f.state.battle!.locked[id]) continue;
    const [, y] = g.target(f.state, id);
    p.center("X", x, y, size * 1.5, p.colors.white);
  }
  if (f.arrived && f.event.kind === "block") {
    const [, y] = g.port(f.event.port!);
    p.badge("[]", x, y, size * 2.2, size * 1.6, size);
    sparks(p, x, y, (f.u - f.contact) / (1 - f.contact), size * 3.2);
  }
}

function scan(p: Painter, f: Frame, g: Circuit) {
  const { mint, white, dim } = p.colors;
  const m = p.portrait;
  const [x, y] = f.event.port === undefined ? g.target(f.state, f.event.targets?.[0]) : g.port(f.event.port);
  const t = ease(f.u / f.contact);
  const w = g.portW + (m ? 4 : 33);
  const h = g.portH + (m ? 8 : 27);
  if (!f.arrived) {
    const cy = lerp(y - h / 2, y + h / 2, t);
    for (let i = 0; i < 5; i++) p.fade(1 - i * .2, () => {
      p.fill(x - w / 2, cy - i * (m ? 2 : 5), w, i ? 1 : 2, i ? mint : white);
    });
    p.corners(x, y, w, h, mint, 7);
  } else {
    const block = f.event.kind === "block";
    p.corners(x, y, w, h, block ? white : dim, 8);
    const progress = (f.u - f.contact) / (1 - f.contact);
    for (const sign of [-1, 1]) sparks(p, x + sign * .51 * w, y + h * .49, progress, g.portW * .29, 12, 73, m ? 10 : 18);
  }
}

function attack(p: Painter, f: Frame, g: Circuit) {
  const { event, u, before: b } = f;
  if (!b) return;
  const m = p.portrait;
  const { mint, white, dim, normal } = p.colors;
  const t = ease(u / f.contact);
  if (b.intent.action === "ISOLATE") return isolate(p, f, g);
  if (event.kind === "block") return scan(p, f, g);
  switch (b.intent.action) {
    case "LOCK": return scan(p, f, g);
    case "CORRUPT": {
      const [x, y] = g.port(event.port!);
      const h = m ? 15 : 23;
      const cy = y + h * .53;
      p.fill(x - g.portW * .44, cy - h / 2, g.portW * .88, h);
      const state = "Draw -1 [2]";
      const cursor = Math.floor(t * state.length);
      const noise = Array.from({ length: state.length - cursor }, (_, i) =>
        "/01##X"[Math.floor(hash(Math.floor(u * 18) + i) * 6)]).join("");
      p.center(state.slice(0, cursor) + noise, x, cy, h * .81, white, true, g.portW - 8);
      break;
    }
    case "RECLAIM": {
      const [x, y] = g.ram(event.slot!);
      const w = m ? 106 : 290, h = m ? 46 : 48;
      const cx = x - w / 2 + w * t;
      p.fill(x - w / 2, y - h / 2, w * t, h);
      p.fill(cx, y - h / 2, m ? 3 : 7, h, white);
      for (let i = 0; i < 16; i++) {
        const d = t - i / 16;
        if (d >= 0) p.fade(1 - d, () => p.center("010:...#"[i % 8],
          x - w / 2 + w * i / 16, y + (m ? 48 : 99) * d ** 2, m ? 10 : 16, mint));
      }
      break;
    }
    case "ROTATE": {
      const index = event.port!;
      const [x, y] = g.port(index);
      const side = index < 3 ? -1 : 1;
      const tail = g.port(index < 3 ? 2 : 5);
      const elbow = x + side * (m ? 40 : 148);
      const path: Point[] = [[x, y], [elbow, y], [elbow, tail[1]], tail];
      p.line(path, normal, 1.2, [4, 4]);
      pulse(p, path, u * 1.28, m ? 11 : 24);
      const chip = f.state.slots[index]!;
      const at = pointAlong(path, t);
      p.badge(m ? ">>" : chip.kind, ...at, m ? 24 : 135, m ? 19 : 35, m ? 12 : 20);
      break;
    }
    case "DRAIN": {
      const count = event.count ?? 0;
      if (!count) break;
      const start: Point = m ? [104, 397] : [358, 784];
      const dest: Point = m ? [104, 333] : [358, 638];
      const via = m ? 114 : 385;
      const path: Point[] = [start, [via, start[1]], [via, dest[1]], dest];
      p.line(path, dim, 1.25, [3, 4]);
      for (let i = 0; i < count; i++) {
        const time = i === 0 && count === 2 ? firstDebit : f.contact;
        const dt = count === 2 ? 1 - (time - u) / firstDebit : u / time;
        if (dt >= 0 && dt < 1) {
          pulse(p, path, dt, m ? 8 : 13);
          const [, y] = pointAlong(path, dt);
          p.badge(dt > .67 ? "+12" : "-1", via + (m ? 4 : 20), y, m ? 25 : 45, m ? 15 : 23, m ? 10 : 15);
        }
      }
      break;
    }
    case "QUARANTINE": {
      const [x, y] = g.host(event.targets![0]);
      const h = (m ? 75 : 136) * t;
      p.fill(x - (m ? 55 : 82), y - h / 2, m ? 110 : 164, h);
      p.center("X", x, y, m ? 34 : 80, dim);
      break;
    }
    case "SPLIT":
      for (const sign of [-1, 1]) {
        const x = g.x + sign * (m ? 51 : 202) * out(u);
        p.center(sign === -1 ? "[" : "]", x, g.y, m ? 61 : 132, mint);
        sparks(p, x, g.y, u, m ? 38 : 138);
      }
      break;
  }
}

function overload(p: Painter, f: Frame, g: Circuit) {
  const { white, mint, normal, dim } = p.colors;
  const m = p.portrait;
  const reward = f.event.kind === "reward";
  const impact = f.event.kind === "win" || reward;
  const t = impact ? 1 : clamp(f.u / .51);
  const y = g.y + g.pitch * .5 * t;
  const wall = m ? 365 : 1568;
  const size = m ? 8 : 17;
  const n = m ? 7 : 12;
  if (!impact && t < 1) {
    const count = p.low ? 21 : m ? 28 : 64;
    for (let i = 0; i < count; i++) {
      const d = (m ? 118 : 462) * (1 - ease(t)) * (.3 + hash(i * 83));
      const a = i * 5.13 + t * 1.45;
      p.fade(t * 2, () => p.center(i % 3 ? "#" : "1", g.x + Math.cos(a) * d,
        g.y + Math.sin(a) * d * .42, size, i % 3 ? normal : white));
    }
  }
  const fire = impact ? 1 : ease((f.u - .62) / .38);
  const cx = lerp(g.x, wall, fire);
  for (let i = m ? -n : -16; i <= (m ? n : 6); i++) {
    const time = reward ? 1 : impact ? clamp(f.u * 1.5 - Math.abs(i / n) * .54) : 0;
    const dy = (i === 0 ? 1 : Math.sign(i)) * time * time * n * size;
    const dx = (hash(i + 11) - .27) * 102 * time;
    p.fade(t * (1 - time), () => p.center(i % 2 ? m ? "|#|" : "|#|#|" : m ? "+-+" : "+-+-+", wall + dx, y + i * size + dy, size, i % 2 ? mint : normal));
  }
  if (impact) {
    if (!reward) sparks(p, wall, y, f.u, m ? 127 : 321, 99, 49, m ? 11 : 21);
    p.badge("<< BREACH >>", g.x, y, m ? 114 : 294, m ? 24 : 47, m ? 13 : 30, white);
  } else {
    if (fire) {
      p.line([[g.x, y], [cx, y]], dim, size * 1.2);
      p.line([[g.x, y], [cx, y]], white, size * .26);
    }
    p.center("<###>", cx, y, size * (1 + t), white);
    if (t > .45) p.corners(cx, y, size * (9 - t * 3), size * (8 - t * 4), mint);
  }
}

export function impact(p: Painter, f: Frame, g: Circuit) {
  if (p.reduced) return;
  const { event, u } = f;
  const m = p.portrait;
  const { white, mint, black } = p.colors;
  switch (event.kind) {
    case "block":
    case "attack": return attack(p, f, g);
    case "shield": {
      const [x, y] = g.target(f.state, event.targets?.[0]);
      const spread = 1.45 - out(u) * .45;
      p.corners(x, y, g.portW * spread, g.portH * spread, white);
      sparks(p, x, y, u, g.portW * .76);
      break;
    }
    case "limit":
      if (!f.arrived) for (const i of [0, 4]) {
        const [x, y] = g.card(i, 5);
        p.corners(x, y, m ? 69 : 191, m ? 110 : 227, white, m ? 17 : 36, 3);
        p.badge("CUT", x, y, m ? 64 : 178, m ? 24 : 48, m ? 13 : 26);
      }
      break;
    case "lose": {
      const cut = ease((u - .53) / .32);
      const h = p.h * cut * .5;
      p.fill(0, 0, p.w, h, black);
      p.fill(0, p.h - h, p.w, h, black);
      if (cut > .8) {
        const width = p.w * (1 - ease((u - .84) / .16));
        p.fill((p.w - width) / 2, p.h / 2 - 1, width, 2, mint);
      }
      break;
    }
    case "charge":
    case "win":
    case "reward":
      if (!g.migration && f.state.report?.status !== "HALTED") overload(p, f, g);
      break;
    case "overflow":
      for (let i = 0; i < 5; i++) {
        const step = clamp(u * 1.35 - i * .09);
        const size = g.scale * (98 + 298 * step);
        p.fade(1 - step, () => p.corners(g.x, g.y, size, size, white, size * .17));
      }
      sparks(p, g.x, g.y, u, g.scale * 321, 74);
      break;
  }
}
