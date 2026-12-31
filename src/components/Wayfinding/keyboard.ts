type Stop = "bio" | "desk" | "cabinet" | "cv";

export type Crossing = {
  from: Stop;
  to: Stop;
  reverse: boolean;
  offset: number;
};

const controls = "[data-scene-action]:not([data-passage]), button[data-scene-item], [data-studio-return]";

function stops(root: ParentNode, selector: string) {
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(node =>
    node.tabIndex >= 0 && !node.matches(":disabled") && !node.closest("[hidden],[inert]") && node.getClientRects().length);
}

export function tabCrossing(target: HTMLElement, reverse: boolean, cabinet: boolean): Crossing | undefined {
  if (target.hasAttribute("data-enter-desk")) {
    if (!reverse) return { from: "bio", to: "desk", reverse, offset: 0 };
    return;
  }
  if (target.hasAttribute("data-cv-document")) {
    if (reverse) return { from: "cv", to: "cabinet", reverse, offset: 0 };
    return;
  }
  if (!target.matches(controls)) return;
  const actions = stops(document, controls);
  if (target !== actions.at(reverse ? 0 : -1)) return;
  return cabinet
    ? { from: "cabinet", to: reverse ? "desk" : "cv", reverse, offset: 0 }
    : { from: "desk", to: reverse ? "bio" : "cabinet", reverse, offset: 0 };
}

export function crossingFocus({ to, reverse, offset }: Crossing, links: HTMLElement | null) {
  if (to === "bio") return document.querySelector<HTMLElement>("[data-enter-desk]");
  const actions = to === "cv"
    ? links && stops(links, "a[href], button")
    : stops(document, controls);
  if (!actions?.length) return;
  const index = Math.min(offset, actions.length - 1);
  return actions.at(reverse ? -1 - index : index);
}
