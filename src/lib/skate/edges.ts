import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { BOARD_LENGTH, profileSegment, rampSlope, type Park, type Ramp } from "./park";

const margin = .001;
const reach = BOARD_LENGTH / 2 + margin;
const halfWidth = SKATE.ride.wallClearance + margin;

type Line = {
  name: string;
  kind: "rail" | "coping" | "edge";
  airOnly?: true;
  axis: "x" | "z";
  cross: number;
  trace?: Ramp["profile"];
  inside?: 1 | -1;
  ramp?: Ramp;
  rail?: Park["rails"][number];
};

export type GrindLine = Line & {
  start: number;
  end: number;
  length: number;
  positionAt(distance: number): number;
  distanceAlong(s: number): number;
  heightAt(s: number): number;
  slopeAt(s: number): number;
};

function interpolate(points: Ramp["profile"], s: number) {
  const i = profileSegment(points, s);
  const [a, u] = points[i], [b, v] = points[i + 1];
  if (s <= a) return u;
  if (s >= b) return v;
  return u + (v - u) * ((s - a) / (b - a));
}

export function lineFrame(line: GrindLine, s: number) {
  const { trace } = line;
  if (!trace) return line.axis === "x" ? { dx: 1, dz: 0, cross: line.cross } : { dx: 0, dz: 1, cross: line.cross };
  const i = profileSegment(trace, s);
  const [a, u] = trace[i], [b, v] = trace[i + 1];
  const length = Math.hypot(v - u, b - a);
  const cross = u + (v - u) * (s - a) / (b - a);
  const along = (b - a) / length, side = (v - u) / length;
  return line.axis === "x" ? { dx: along, dz: side, cross } : { dx: side, dz: along, cross };
}

function path(line: Line, points: Ramp["profile"]): GrindLine {
  const { name, kind, axis, cross, airOnly, trace, inside, ramp, rail } = line;
  let length = 0;
  const distance: [number, number][] = [], position: [number, number][] = [];
  const slopes: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const [s, y] = points[i];
    if (i) {
      const across = trace ? trace[i][1] - trace[i - 1][1] : 0;
      const along = s - points[i - 1][0], rise = y - points[i - 1][1];
      slopes.push(rise / Math.hypot(along, across));
      length += Math.hypot(along, rise, across);
    }
    distance.push([s, length]);
    position.push([length, s]);
  }
  return {
    name, kind: airOnly ? "rail" : kind, axis, cross, airOnly, trace, inside, ramp, rail,
    start: points[0][0], end: points[points.length - 1][0], length,
    positionAt: d => interpolate(position, d),
    distanceAlong: s => interpolate(distance, s),
    heightAt: s => interpolate(points, s),
    slopeAt: s => slopes[profileSegment(points, s)],
  };
}

export function trimWidth(ramp: Ramp) {
  return ramp.kind === "bridge" ? .004 : .003;
}

export function hasCoping({ kind }: Ramp) {
  return kind === "quarter" || kind === "wall" || kind === "kicker";
}

function obstacles(park: Park, axis: Line["axis"], cross: number) {
  const horizontal = axis === "x";
  return park.walls.filter(wall => cross + halfWidth > (horizontal ? wall.back : wall.left)
    && cross - halfWidth < (horizontal ? wall.front : wall.right)).map(wall => ({
    start: horizontal ? wall.left : wall.back,
    end: horizontal ? wall.right : wall.front,
    height: wall.height,
  }));
}

function level(line: Line, start: number, end: number, y: number, park?: Park) {
  if (park) {
    if (line.axis === "x") end = Math.min(end, CONFIG.workstation.RIGHT_WALL_X - reach);
    for (const wall of obstacles(park, line.axis, line.cross)) {
      if (wall.height <= y) continue;
      if (wall.end <= start) start = Math.max(start, wall.end + reach);
      if (wall.start >= end) end = Math.min(end, wall.start - reach);
    }
  }
  return path(line, [[start, y], [end, y]]);
}

export function copingLine(ramp: Ramp, park?: Park): GrindLine {
  const { profile, axis, left, right, back, front, kind } = ramp;
  const first = profile[0], last = profile[profile.length - 1];
  const inside = first[1] > last[1] ? 1 : -1;
  const [cross, y] = inside === 1 ? first : last;
  const name = kind === "wall" ? "Wall Coping" : kind === "kicker" ? "Kicker Coping" : "Quarter Coping";
  const along = axis === "x" ? "z" : "x";
  return level({ name, kind: "coping", axis: along, cross, inside, ramp },
    along === "x" ? left : back, along === "x" ? right : front, y, park);
}

function sideEdges(park: Park, ramp: Ramp, inside: 1 | -1, lines: GrindLine[]) {
  const { profile, kind, axis } = ramp;
  const horizontal = axis === "x";
  const low = horizontal ? ramp.back : ramp.left, high = horizontal ? ramp.front : ramp.right;
  const cross = (inside === 1 ? low : high) + inside * trimWidth(ramp) / 2;
  const outside = cross - inside * halfWidth;
  const walls = obstacles(park, axis, cross);
  const name = kind[0].toUpperCase() + kind.slice(1) + " Edge";
  function exposed(s: number, y: number) {
    const height = horizontal ? park.groundHeight(s, outside) : park.groundHeight(outside, s);
    if (y - height < SKATE.ride.curb) return false;
    const slope = horizontal ? rampSlope(ramp, s, cross) : rampSlope(ramp, cross, s);
    if ((kind === "quarter" || kind === "wall") && Math.abs(slope) > Math.sqrt(3)) return false;
    const span = reach / Math.hypot(1, slope);
    return !walls.some(wall => {
      const from = Math.max(s - span, wall.start), to = Math.min(s + span, wall.end);
      const lower = slope > 0 ? from : to;
      return from < to && y + (lower - s) * slope < wall.height;
    });
  }
  let start = 0;
  for (let i = 0; i <= profile.length; i++) {
    if (i < profile.length && exposed(...profile[i])) continue;
    if (i - start > 1) {
      const line = path({ name, kind: "edge", axis, cross, inside, ramp }, profile.slice(start, i));
      if (line.length >= BOARD_LENGTH) lines.push(line);
    }
    start = i + 1;
  }
}

export function rampEdges(park: Park, ramp: Ramp) {
  const lines: GrindLine[] = [];
  sideEdges(park, ramp, 1, lines);
  if (ramp.kind !== "wall") sideEdges(park, ramp, -1, lines);
  return lines;
}

export function makeGrindLines(park: Park): GrindLine[] {
  const lines = park.rails.map(rail => {
    const source: Line = { name: rail.name, kind: "rail", axis: "x", cross: rail.z1, rail };
    return rail.profile ? path(source, rail.profile) : level(source, rail.x1, rail.x2, rail.y, park);
  });
  if (park.edges) {
    for (const edge of park.edges) {
      const { profile } = edge;
      const start = park.bounds.back + reach;
      if (edge.axis === "z" && edge.trace && profile[0][0] < start) {
        const trim = (points: Ramp["profile"]): Ramp["profile"] =>
          [[start, interpolate(points, start)], ...points.filter(([z]) => z > start)];
        lines.push(path({ ...edge, trace: trim(edge.trace) }, trim(profile)));
      } else lines.push(path(edge, profile));
    }
    return lines;
  }
  for (const ramp of park.ramps) {
    if (hasCoping(ramp)) lines.push(copingLine(ramp, park));
    lines.push(...rampEdges(park, ramp));
  }
  return lines;
}
