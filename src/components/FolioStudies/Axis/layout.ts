import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { AXIS } from "@/config/studyAxis";
import type { HeroLayoutContextType } from "@/context/HeroLayoutContext";
import { heroModelPlacement, heroTextOffsets } from "@/lib/heroModelPlacement";

const { lerp, smoothstep } = MathUtils;
const { entry, exit } = AXIS;

export function compose(layout: HeroLayoutContextType) {
  const { viewport, leftX, rightX, titleY, titleSettledFontSize } = layout;
  const width = rightX - leftX;
  const height = viewport.height;
  const role = width * CONFIG.heroLayout.PROFESSION_FONT_SIZE;
  const clearance = Math.min(height, viewport.width) * AXIS.clearance;
  const statement = Math.min(width * AXIS.statement, (width / 2 - clearance) / AXIS.measure);
  const padding = width * AXIS.breathingRoom;
  const axis = (heroModelPlacement(layout, 0, 1).y + AXIS.eye + AXIS.elevation) * height;

  function at(p: number, time: number, pressure: number, reduced: boolean) {
    const clear = smoothstep(p, ...exit.clear);
    const dock = smoothstep(p, ...exit.dock);
    const cross = smoothstep(p, ...exit.cross);
    const join = smoothstep(p, ...exit.join);
    const retract = smoothstep(p, ...exit.retract);
    const title = titleY + heroTextOffsets(p, height).title - titleSettledFontSize / 2;
    const line = axis + exit.lift * height * p;
    const baseline = line - padding - role / 2;
    const stroke = smoothstep(time, entry.start, entry.start + entry.stroke);
    const gap = (Math.max(width * AXIS.space, height * AXIS.grip.radiusX) + width * pressure * AXIS.grip.pressure) * (1 - join);
    const start = lerp(leftX, rightX, retract);
    const half = Math.max(start, -gap);
    const leftEnd = lerp(start, half, stroke);
    const rightStart = lerp(rightX, Math.max(start, gap), stroke);
    return {
      layout, p, pressure, reduced,
      line: lerp(line, title + role * .6 + padding + role / 2, dock),
      start, leftEnd, rightStart,
      ruleOpacity: AXIS.ruleAlpha * (1 - retract),
      statementY: line + padding + clear * statement,
      statementOpacity: 1 - clear,
      cross: reduced ? Number(cross >= .5) : cross,
      leftY: lerp(baseline, title + role * .6, dock),
      rightY: lerp(baseline - role * 1.2 * smoothstep(cross, 0, .5), title - role * .6, dock),
      time,
    };
  }
  return { at, role, statement };
}

export type AxisFrame = ReturnType<ReturnType<typeof compose>["at"]>;
