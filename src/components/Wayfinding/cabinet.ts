import { Vector3, type Camera, type Group, type Object3D } from "three";
import { CONFIG } from "@/config/constants";
import { portraitDesk } from "@/lib/mobileComposition";

const { PAPER, RECORD_SIZE, WAYFINDING: W } = CONFIG.workstation;

export function cabinetAnchor() {
  const point = new Vector3();
  let anchor: Object3D | undefined;
  let obstacles: HTMLElement[] = [];
  let previous = "";
  let lastWidth = 0, lastHeight = 0;
  let fixed = false;
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  return (element: HTMLButtonElement, room: Group, camera: Camera, width: number, height: number) => {
    const phone = portraitDesk(width, height);
    const resized = lastWidth !== width || lastHeight !== height;
    if (resized || !obstacles.length || obstacles.some(item => !item.isConnected)) {
      lastWidth = width;
      lastHeight = height;
      obstacles = Array.from(document.querySelectorAll<HTMLElement>("[data-scene-item], [data-scene-action='View CV']"));
      previous = "";
    }
    const pinned = !phone && !resized && !!previous && element.matches(":hover, :focus-visible");
    if (pinned) {
      fixed = true;
      return;
    }
    let x = width * W.EDGE;
    let y = height * W.HEIGHT;
    if (!phone) {
      if (!anchor?.parent) anchor = room.getObjectByName("MusicCabinet");
      point.set(PAPER.REST_X, RECORD_SIZE * .45, PAPER.REST_Z);
      anchor?.localToWorld(point).project(camera);
      if (anchor && Math.abs(point.z) <= 1) {
        x = Math.max(x, (1 + point.x) * width / 2);
        y = (1 - point.y) * height / 2;
      }
    }
    const radius = !phone && fine.matches ? W.RADIUS : W.TOUCH_RADIUS;
    const center = Math.max(phone ? width * .07 : x, W.TOUCH_RADIUS + W.GAP);
    const top = Math.round(y);
    let signature = Math.round(center) + "," + top + "," + radius;
    for (const item of obstacles) signature += item.hidden ? "-" : "|" + item.style.transform;
    if (!fixed && previous === signature) return;
    fixed = false;
    previous = signature;
    const gap = W.TOUCH_RADIUS + W.GAP;
    const bounds = obstacles.filter(item => !item.hidden).map(item => item.getBoundingClientRect());
    const blocks = bounds.filter(rect => rect.left < center + radius && rect.right > center - radius)
      .sort((a, b) => a.top - b.top);
    let start = gap, best = Infinity;
    const consider = (end: number) => {
      if (end < start) return;
      const slot = Math.max(start, Math.min(top, end));
      if (Math.abs(slot - top) < Math.abs(best - top)) best = slot;
    };
    for (const rect of blocks) {
      consider(rect.top - gap);
      start = Math.max(start, rect.bottom + gap);
    }
    consider(height - gap);
    const mid = Number.isFinite(best) ? Math.round(best) : top;
    const limit: number = W.RELEASE_RADIUS;
    const reach = { above: limit, below: limit, left: limit, right: limit };
    for (const rect of bounds) {
      if (rect.top >= mid + limit || rect.bottom <= mid - limit) continue;
      if (rect.left >= center + radius) reach.right = Math.min(reach.right, rect.left - center);
      else if (rect.right <= center - radius) reach.left = Math.min(reach.left, center - rect.right);
      else if (rect.bottom <= mid) reach.above = Math.min(reach.above, mid - rect.bottom);
      else if (rect.top >= mid) reach.below = Math.min(reach.below, rect.top - mid);
    }
    for (const [side, length] of Object.entries(reach)) element.style.setProperty("--" + side, Math.floor(length) + "px");
    element.style.left = Math.round(center) + "px";
    element.style.top = mid + "px";
  };
}
