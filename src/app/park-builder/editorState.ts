import { PARK_BUILDER } from "@/config/parkBuilder";
import {
  change, decode, emptyPlan, history, measure, nextId, replace, stepHistory,
  type History, type Item, type Piece, type Plan,
} from "@/lib/skate/blueprint";

type State = {
  edits: History;
  selected: number | null;
  tool: Piece | null;
  list: boolean;
};

export type Action =
  | { type: "choose"; tool: Piece | null }
  | { type: "select"; id: number | null }
  | { type: "add" | "move"; item: Item }
  | { type: "edit"; update: Partial<Item>; group?: string }
  | { type: "plan"; update: Partial<Plan>; group?: string }
  | { type: "history"; redo: boolean }
  | { type: "end" | "duplicate" | "delete" | "reset" | "list" };

export function initialState(): State {
  let plan = emptyPlan;
  try {
    const saved = localStorage.getItem(PARK_BUILDER.storage);
    if (saved) plan = decode(saved);
  } catch {}
  return { edits: history(plan), selected: null, tool: null, list: false };
}

export function editorState(state: State, action: Action): State {
  const { edits, selected } = state, { plan } = edits;
  const item = plan.items.find(entry => entry.id === selected);
  const closed = { ...state, selected: null, tool: null };
  function add(next: Item): State {
    if (plan.items.length >= PARK_BUILDER.limit) return state;
    const id = nextId(plan);
    const updated = { ...plan, items: [...plan.items, { ...next, id }] };
    return { ...closed, edits: change(edits, updated), selected: id, list: true };
  }
  switch (action.type) {
    case "choose": return { ...closed, tool: action.tool, list: false };
    case "select": return { ...closed, selected: action.id, list: action.id !== null };
    case "list": return { ...closed, list: true };
    case "end": return { ...state, edits: { ...edits, group: undefined } };
    case "add": return add(action.item);
    case "move": return { ...closed, edits: change(edits, replace(plan, action.item)), selected: action.item.id, list: true };
    case "edit": return item ? { ...state, edits: change(edits, replace(plan, { ...item, ...action.update }), action.group) } : state;
    case "plan": {
      const updated = { ...plan, ...action.update };
      return { ...(action.update.items ? closed : state), edits: change(edits, updated, action.group) };
    }
    case "duplicate": return item ? add({ ...item, x: measure("x", item.x + 1), z: measure("z", item.z + 1) }) : state;
    case "delete": return item ? { ...closed, edits: change(edits, { ...plan, items: plan.items.filter(i => i !== item) }) } : state;
    case "reset": return { ...closed, list: false, edits: change(edits, emptyPlan) };
    case "history": {
      const result = stepHistory(edits, action.redo);
      const id = result.plan.items.some(i => i.id === selected) ? selected : null;
      return { ...closed, selected: id, edits: result };
    }
  }
}
