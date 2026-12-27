import { type Item, type Piece } from "@/lib/skate/blueprint";
import type { Viewport } from "./viewport";

type Point = { x: number; y: number };
type Drag = {
  start: Point; last: Point; moved: boolean; pan: boolean; piece?: Item; current?: Item; vertical: boolean;
};

export type Actions = {
  select: (id: number | null) => void;
  place: (item: Item) => void;
  move: (item: Item) => void;
};

export function attachPointer(view: Viewport, actions: Actions) {
  const { canvas } = view;
  let tool: Piece | null = null, snap = true;
  let drag: Drag | null = null;
  const pointers = new Map<number, Point>();
  const signal = new AbortController();
  const options = { signal: signal.signal };

  function placement(type: Piece, x: number, y: number) {
    return view.place(type, x, y, snap);
  }

  function cancel() {
    if (drag?.piece) view.preview(drag.piece);
    view.remove(0);
    drag = null;
    pointers.clear();
    canvas.style.cursor = tool ? "crosshair" : "grab";
  }

  function pinch() {
    const [a, b] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  function move(e: PointerEvent) {
    const { clientX: x, clientY: y } = e;
    if (pointers.size === 2 && pointers.has(e.pointerId)) {
      const prev = pinch();
      pointers.set(e.pointerId, { x, y });
      const now = pinch();
      view.zoomBy(now.distance / prev.distance, now.x, now.y);
      view.pan(now.x - prev.x, now.y - prev.y);
      return;
    }
    if (!pointers.size) {
      if (tool && e.pointerType !== "touch") view.preview(placement(tool, x, y));
      canvas.style.cursor = tool ? "crosshair" : view.pick(x, y) ? "move" : "grab";
      return;
    }
    if (!drag || !pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x, y });
    const { piece, start, last, vertical } = drag;
    if (!drag.moved && Math.hypot(x - start.x, y - start.y) < 3) return;
    drag.moved = true;
    if (drag.pan) view.pan(x - last.x, y - last.y);
    else if (tool) view.preview(placement(tool, x, y));
    else if (piece) {
      drag.current = view.move(piece, x - start.x, y - start.y, snap, vertical);
      view.preview(drag.current);
    } else view.orbit(x - last.x, y - last.y);
    drag.last = { x, y };
  }

  canvas.addEventListener("pointerdown", e => {
    if (pointers.size >= 2 || e.button > 2) return;
    canvas.focus({ preventScroll: true });
    const point = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, point);
    canvas.setPointerCapture(e.pointerId);
    if (pointers.size > 1) {
      if (drag?.piece) view.preview(drag.piece);
      drag = null;
      view.remove(0);
      return;
    }
    const pan = e.button !== 0 || e.shiftKey;
    const entry = !pan && !tool ? view.pick(point.x, point.y) : undefined;
    drag = { start: point, last: point, moved: false, pan, piece: entry?.item, vertical: e.altKey };
    if (pan) view.remove(0);
    else if (tool) view.preview(placement(tool, point.x, point.y));
    canvas.style.cursor = pan || (!tool && !entry) ? "grabbing" : tool ? "crosshair" : "move";
  }, options);

  canvas.addEventListener("pointermove", move, options);
  canvas.addEventListener("pointercancel", cancel, options);
  canvas.addEventListener("pointerleave", () => { if (!drag) view.remove(0); }, options);
  canvas.addEventListener("pointerup", e => {
    if (!pointers.has(e.pointerId)) return;
    if (pointers.size === 1 && drag && (drag.last.x !== e.clientX || drag.last.y !== e.clientY)) move(e);
    pointers.delete(e.pointerId);
    if (!drag) return;
    if (!drag.pan) {
      if (tool) {
        view.remove(0);
        if (view.inside(e.clientX, e.clientY)) actions.place(placement(tool, e.clientX, e.clientY));
      } else if (drag.piece) {
        const { current, piece } = drag;
        if (current && (current.x !== piece.x || current.z !== piece.z || current.lift !== piece.lift || current.basis !== piece.basis)) actions.move(current);
        else actions.select(piece.id);
      } else if (!drag.moved) actions.select(null);
    }
    drag = null;
    canvas.style.cursor = tool ? "crosshair" : "grab";
  }, options);
  canvas.addEventListener("contextmenu", e => e.preventDefault(), options);
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    if (drag) return;
    const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
    view.zoomBy(Math.exp(-Math.max(-200, Math.min(200, pixels)) * (e.ctrlKey ? .009 : .0018)), e.clientX, e.clientY);
    if (tool) view.preview(placement(tool, e.clientX, e.clientY));
  }, { ...options, passive: false });
  window.addEventListener("blur", cancel, options);
  return {
    set(next: Piece | null, grid: boolean) {
      snap = grid;
      if (next === tool) return;
      tool = next;
      cancel();
    },
    cancel,
    dragFromMenu(type: Piece, x: number, y: number, commit: boolean) {
      const inside = view.inside(x, y);
      if (commit || !inside) view.remove(0);
      if (inside) {
        const item = placement(type, x, y);
        if (commit) actions.place(item);
        else view.preview(item);
      }
    },
    destroy: () => signal.abort(),
  };
}
