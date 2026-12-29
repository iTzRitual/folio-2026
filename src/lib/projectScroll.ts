import { CONFIG } from "@/config/constants";
import type { DetailsLayout } from "./detailsLayout";

export function projectScroll(
  distance: number,
  stage: DetailsLayout["projectStage"],
  pitch: number,
  last: number,
  previous: number,
) {
  const flow = stage.rail?.flow;
  const offset = flow ? 0 : Math.max(0, Math.min(distance, stage.travel));
  const progress = stage.travel ? (distance + (flow?.focus ?? 0)) / stage.step : distance / pitch + last / 2;
  const nearest = Math.max(0, Math.min(last, Math.round(progress)));
  const index = previous >= 0 && Math.abs(progress - previous) < .5 + CONFIG.detailsLayout.PROJECT_CHANGE_MARGIN
    ? previous : nearest;
  return { offset, index, progress: Math.max(0, Math.min(progress, last)) };
}
