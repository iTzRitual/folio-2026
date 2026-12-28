import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { CURSORS } from "@/config/studyCursors";
import { projectsData } from "@/data/content";
import type { DetailsLayout } from "@/lib/detailsLayout";

const { layout: L, motion: M, hands } = CURSORS;
const { lerp, smoothstep, clamp } = MathUtils;
const count = projectsData.length;

export function cursorLayout(layout: DetailsLayout, width: number) {
  const { bodyFontSize: em, headingFontSize: heading, projectStage: stage } = layout;
  const top = heading * L.head;
  const height = Math.min(stage.block * L.maxHeight, width * L.maxWidth / CONFIG.projectPreview.ASPECT,
    stage.panelHeight - top - (L.foot + L.bottom) * em);
  const gap = em * L.gap;
  const wide = height * CONFIG.projectPreview.ASPECT;
  const narrow = (width - wide) / (count - 1) - gap;
  const center = top + height / 2;
  const bottom = top + height + (L.foot + .6) * em;
  return { width, height, center, bottom, wide, narrow, gap, em, heading };
}

export type Grid = ReturnType<typeof cursorLayout>;

function pose() {
  return { weight: 1 / count, edges: [0, 0], bow: [0, 0], grip: [0, 0], caption: 0 };
}

export function createGesture() {
  const panels = projectsData.map(({ slug }) => ({
    grips: CURSORS.projects[slug].grips,
    ...pose(), from: pose(), left: 0, width: 0, height: 0, y: 0,
  }));
  const arrows = hands.map(() => ({
    x: 0, y: 0, fromX: 0, fromY: 0, scale: 1, angle: 0, opacity: 0,
  }));
  let target = -1;
  let time = 0;
  let duration: number = M.duration;
  let direction = 1;

  function begin(active: number, grid: Grid) {
    const first = target < 0;
    duration = first || time > M.release ? M.duration : M.retarget;
    direction = first ? 1 : Math.sign(active - target);
    target = active;
    time = 0;
    for (const panel of panels) {
      panel.from = {
        weight: panel.weight, edges: [...panel.edges], bow: [...panel.bow],
        grip: [...panel.grip], caption: panel.caption,
      };
    }
    arrows.forEach((arrow, i) => {
      arrow.fromX = first ? grid.width * (i ? .85 : .29) : arrow.x;
      arrow.fromY = first ? hands[i].side * grid.height * .39 : arrow.y;
      if (first) arrow.opacity = 0;
    });
  }

  function update(active: number, grid: Grid, dt: number, instant: boolean, scroll: number, exposure: number) {
    if (active !== target) begin(active, grid);
    if (instant) time = 1;
    else if (time > 0 || exposure >= M.start) time = Math.min(1, time + dt / duration);
    const spread = smoothstep(time, ...M.spread);
    const close = smoothstep(time, ...M.close);
    const { height, narrow, wide, gap, em } = grid;
    let left = 0;
    panels.forEach((panel, index) => {
      const current = index === active;
      const { from } = panel;
      panel.weight = lerp(from.weight, Number(current), spread);
      panel.width = lerp(narrow, wide, panel.weight);
      panel.left = left;
      left += panel.width + gap;
      panel.caption = current ? lerp(from.caption, 1, smoothstep(time, .56, .87)) :
        from.caption * (1 - smoothstep(time, 0, .22));
      hands.forEach(({ side }, i) => {
        const delay = side === direction ? M.stagger : 0;
        const dock = M.catch + delay;
        const drag = clamp((time - dock - M.grip) / M.pull, 0, 1);
        const pull = 1 - (1 - drag) ** 3 * (1 + 3 * drag - 5 * drag * drag);
        const tension = 16 * drag * drag * (1 - drag) ** 2;
        const open = current ? lerp(from.edges[i], 1, pull) : from.edges[i] * (1 - close);
        panel.edges[i] = open;
        panel.bow[i] = from.bow[i] * (1 - close) + (current ? (1 - from.edges[i]) * tension * M.bow : 0);
        panel.grip[i] = lerp(from.grip[i], Number(current), smoothstep(time, dock - .12, dock));
      });
      const half = height * .5 * (1 - L.foldedHeight);
      panel.height = height * L.foldedHeight + half * (panel.edges[0] + panel.edges[1]);
      panel.y = half * (panel.edges[0] - panel.edges[1]) * .5;
    });

    const panel = panels[active];
    const aim = instant ? 0 : clamp(scroll - active, -.5, .5);
    const anticipate = Math.sign(aim) * smoothstep(Math.abs(aim), .12, .54);
    hands.forEach(({ side, angle }, i) => {
      const arrow = arrows[i];
      const delay = side === direction ? M.stagger : 0;
      const dock = M.catch + delay;
      const travel = smoothstep(time, 0, dock);
      const release = smoothstep(time, M.release + delay, M.settle + delay * .19);
      const press = smoothstep(time, dock - .035, dock + M.grip) * (1 - release);
      const arc = 4 * travel * (1 - travel);
      const dx = release * em * (anticipate * M.lead - side * M.rest);
      const dy = side * (arc * height * M.arc + release * em * M.rest);
      arrow.x = lerp(arrow.fromX, panel.left + panel.width * panel.grips[i], travel) + dx;
      arrow.y = lerp(arrow.fromY, panel.y + side * panel.height * .5, travel) + dy;
      if (side > 0) {
        const clearance = smoothstep(arrow.x, grid.heading * 8, grid.heading * 9);
        const limit = grid.center - grid.heading * 1.1 - em * M.clearance;
        arrow.y = Math.min(arrow.y, lerp(limit, height * .6, clearance));
      }
      arrow.scale = lerp(1, M.press, press);
      arrow.angle = angle + (direction * arc + release * anticipate * .5) * M.tilt - side * press * .16;
      arrow.opacity = instant || !time ? 0 : Math.min(1, arrow.opacity + dt * 8);
    });
    return time;
  }

  function reset() {
    target = -1;
    for (const panel of panels) Object.assign(panel, pose());
  }

  return { panels, arrows, update, reset };
}

export type Gesture = ReturnType<typeof createGesture>;
