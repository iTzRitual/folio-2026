import { PARK_BUILDER as config } from "@/config/parkBuilder";

export type Piece = keyof typeof config.items;
export type Field = "x" | "z" | "lift" | "width" | "height" | "depth" | "rotation";
export type Item = Record<Field, number> & { id: number; type: Piece; note: string; basis: "ground" | "desk" };
export type Plan = { title: string; base: "klodzko" | "slab"; items: Item[] };
export type History = { past: Plan[]; plan: Plan; future: Plan[]; group?: string };
export const palette = Object.keys(config.items) as Piece[];
export const emptyPlan: Plan = { title: "Szkic 01", base: "klodzko", items: [] };
export const fields = {
  x: [-30, 65], z: [-45, 45], lift: [-12, 24],
  width: [.1, 45], depth: [.05, 45], height: [.05, 20], rotation: [-360, 360],
} as const;

export function adjustable(type: Piece, key: Field) {
  if (key === "x" || key === "z" || key === "lift") return true;
  if (type === "note") return false;
  return key !== "height" || config.items[type].height > 0;
}

export function measure(key: Field, n: number, grid = false) {
  if (!Number.isFinite(n)) throw new Error("Nieprawidłowa liczba.");
  const [min, max] = fields[key];
  const step = grid ? config.snap : .01;
  const value = Number((Math.round(n / step) * step).toFixed(2));
  if (key === "rotation" && (value > max || value < min)) return value % 360;
  return Math.max(min, Math.min(max, value));
}

export function nextId({ items }: Plan) {
  const next = Math.max(0, ...items.map(item => item.id)) + 1;
  if (next <= 999) return next;
  let id = 1;
  while (items.some(item => item.id === id)) id++;
  return id;
}

export function isDeck(type: Piece) {
  return type === "floor" || type === "platform";
}

export function makeItem(type: Piece, id: number, x: number, z: number, grid = true): Item {
  const { width, depth, height } = config.items[type];
  return { id, type, x: measure("x", x, grid), z: measure("z", z, grid), basis: isDeck(type) ? "desk" : "ground", lift: isDeck(type) ? 3 : 0, width, depth, height, rotation: 0, note: "" };
}

export function replace(plan: Plan, item: Item): Plan {
  return { ...plan, items: plan.items.map(prev => prev.id === item.id ? item : prev) };
}

export function encode(plan: Plan) {
  return JSON.stringify({
    schema: config.schema, unit: "m", coordinates: "KLODZKO.origin, +x right, +z front, lift above basis (desk Y=0 or ground), floor/platform anchored at top, positive rotation clockwise from -z",
    ...plan,
  }, null, 2);
}

function invalid(): never {
  throw new Error("Nieprawidłowy szkic. Wklej cały JSON z Park Buildera.");
}

function label(value: unknown, limit: number) {
  if (typeof value !== "string" || value.length > limit) invalid();
  return value;
}

export function decode(text: string): Plan {
  if (text.length > 150000) invalid();
  let source;
  try { source = JSON.parse(text); } catch { invalid(); }
  if (source?.schema !== config.schema || source.unit !== "m" || !["klodzko", "slab"].includes(source.base)
    || !Array.isArray(source.items) || source.items.length > config.limit) invalid();
  const ids = new Set<number>();
  const items = source.items.map((row: Item) => {
    if (!row || !palette.includes(row.type) || !Number.isSafeInteger(row.id) || row.id < 1 || row.id > 1e6 || ids.has(row.id)) invalid();
    ids.add(row.id);
    const item = makeItem(row.type, row.id, row.x, row.z, false);
    for (const key of Object.keys(fields) as Field[]) {
      const n = row[key];
      if (!Number.isFinite(n) || (adjustable(row.type, key) ? n !== measure(key, n) : n !== item[key])) invalid();
      item[key] = n;
    }
    if (row.basis !== "ground" && row.basis !== "desk") invalid();
    item.basis = row.basis;
    item.note = label(row.note, config.noteLength);
    return item;
  });
  return { title: label(source.title, config.titleLength), base: source.base, items };
}

export function history(plan: Plan): History {
  return { plan, past: [], future: [] };
}

export function change(state: History, plan: Plan, group?: string): History {
  if (plan === state.plan) return state;
  const past = group && state.group === group ? state.past : [...state.past, state.plan].slice(-config.history);
  return { plan, past, group, future: [] };
}

export function stepHistory(state: History, redo: boolean): History {
  const { past, plan, future } = state;
  if (redo) return future.length ? { plan: future[0], past: [...past, plan], future: future.slice(1) } : state;
  return past.length ? { plan: past[past.length - 1], past: past.slice(0, -1), future: [plan, ...future] } : state;
}
