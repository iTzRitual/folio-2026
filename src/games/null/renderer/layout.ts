import type { RunState } from "../engine/types";
import type { Painter, Point } from "./painter";

export function circuit(p: Painter, migration: boolean) {
  const m = p.portrait, compact = p.compact;
  const x = m ? 250 : 1030;
  const y = m ? migration ? 225 : 247 : migration ? 264 : 280;
  const dx = m ? 85 : migration ? 235 : 361;
  const py = m ? migration ? 169 : 172 : migration ? 159 : 148;
  const pitch = m ? migration ? 55 : 75 : migration ? 105 : 139;
  const cardY = m ? 689 : compact ? 721 : 750;
  const scale = m ? .207 : migration ? .665 : .983;
  const portW = m ? 77 : migration ? 177 : 220;
  const portH = m ? migration ? 42 : 50 : migration ? 62 : 76;
  const ramY = m ? 450 : compact ? 523 : 534;
  const handScale = compact ? .885 : .976;
  const port = (index: number): Point => [x + dx * (index < 3 ? -1 : 1), py + index % 3 * pitch];
  const ram = (index: number): Point => [m ? 74 + index * 121 : 749 + 341 * index, ramY];
  const card = (i: number, count: number): Point => [(m ? 195 : x) + (i - (count - 1) / 2) * (m ? 73 : 205), cardY];
  const host = (id: string): Point => [x + (id === "A" ? -1 : 1) * (m ? 68 : 490), m ? 352 : 256];
  const bus = m ? 40 : migration ? 126 : 204;
  const link = (index: number): Point[] => {
    const side = index < 3 ? -1 : 1;
    const [px, py] = port(index);
    const mx = x + bus * side;
    return [[px - (portW / 2) * side, py], [mx, py], [mx, y], [x + side * (m ? 12 : migration ? 44 : 96), y]];
  };
  const hostPath = (id: string): Point[] => {
    const [hx, hy] = host(id);
    const bend = m ? 296 : 451;
    return [[x, y + (m ? 27 : 110)], [x, bend], [hx, bend], [hx, hy + (m ? -34 : 133)]];
  };
  const tempPath = (index: number): Point[] => {
    const [rx, ry] = ram(index);
    const bend = m ? 406 : 481;
    return [[rx, ry - (m ? 21 : 27)], [rx, bend], [x, bend], [x, y + (m ? 23 : migration ? 110 : 134)]];
  };
  const target = (s: RunState, id?: string): Point => {
    if (id === "A" || id === "B") return host(id);
    const index = s.slots.findIndex(r => r?.id === id && !!id);
    if (index >= 0) return port(index);
    const temp = s.battle?.ram.find(t => t.id === id);
    if (temp) return ram(temp.slot);
    const key = id && s.battle ? s.battle.hand.indexOf(id) : -1;
    if (key >= 0) return card(key, s.battle!.hand.length);
    return [x, y];
  };
  return { x, y, migration, portW, portH, ramY, pitch, cardY, scale, handScale, port, ram, host, link, hostPath, tempPath, card, target };
}

export type Circuit = ReturnType<typeof circuit>;
