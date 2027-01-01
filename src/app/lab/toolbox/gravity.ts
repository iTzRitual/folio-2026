import { dockLabelMetrics, drawDockLabel } from "@/lib/dockLabel";
import { pile } from "@/lib/crtApps/stackPhysics";
import { field, tiles, unit } from "@/lib/crtApps/tiles";

export function animatePile(node: HTMLDivElement, tip: HTMLCanvasElement, compact: boolean, still: boolean) {
  const sim = pile(compact);
  const { width, height } = field(compact);
  const elements = Array.from(node.querySelectorAll("button"));
  const ctx = tip.getContext("2d")!;
  const metrics = dockLabelMetrics(compact ? 22 : 19);
  const tipHeight = Math.ceil(metrics.height + metrics.arrowHeight + 4);
  tip.width = width * 2;
  tip.height = tipHeight * 2;
  ctx.scale(2, 2);
  let hover = -1;
  function paintTip() {
    const body = sim.bodies[hover];
    if (!body) return;
    const { x, y } = body.getPosition();
    const angle = body.getAngle();
    const extent = Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle));
    const top = y * unit - tiles[hover].size * (.4 * extent + .1);
    ctx.clearRect(0, 0, width, tipHeight);
    drawDockLabel(ctx, tiles[hover].label, x * unit, width, { ...metrics, tooltipY: 2 });
    tip.style.transform = "translateY(" + Math.max(0, (top - tipHeight - 7) / tipHeight * 100) + "%)";
  }
  let frame = 0;
  let last = 0;
  let elapsed = 0;
  const asleep = new Uint8Array(elements.length);
  let visible = 0;
  function paint() {
    sim.bodies.forEach((body, i) => {
      const sleeping = !body.isAwake();
      if (sleeping && asleep[i]) return;
      asleep[i] = Number(sleeping);
      const { x, y } = body.getPosition();
      const side = tiles[i].size;
      const style = elements[i].style;
      style.transform = `translate3d(${x * unit / side * 100 - 50}%,${y * unit / side * 100 - 50}%,0) rotate(${body.getAngle()}rad)`;
      if (i >= visible) style.visibility = "visible";
    });
    visible = sim.bodies.length;
    if (hover >= 0) paintTip();
  }
  function render(now: number) {
    elapsed += last ? Math.min((now - last) / 1000, .05) : sim.step;
    last = now;
    while (elapsed >= sim.step) {
      sim.advance();
      elapsed -= sim.step;
    }
    paint();
    frame = sim.moving() ? requestAnimationFrame(render) : 0;
  }
  function wake() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(render);
  }
  if (still) {
    for (let i = 0; i < 960 && sim.moving(); i++) sim.advance();
    paint();
  } else wake();

  function point(x: number, y: number): [number, number] {
    const box = node.getBoundingClientRect();
    return [(x - box.left) / box.width * width / unit, (y - box.top) / box.height * height / unit];
  }
  return {
    label(index: number) {
      if (hover === index) return;
      hover = index;
      tip.hidden = hover < 0;
      if (hover >= 0) paintTip();
    },
    grab(i: number, x: number, y: number) {
      sim.grab(i, ...point(x, y));
      wake();
    },
    move(x: number, y: number) {
      sim.move(...point(x, y));
      wake();
    },
    release() {
      sim.release();
      wake();
    },
    bounce(i: number) {
      sim.bounce(i);
      wake();
    },
    dispose() { cancelAnimationFrame(frame); },
  };
}
